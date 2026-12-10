using System.Diagnostics;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using LittleNest.Shared.Auth;
using LittleNest.Shared.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace LittleNest.Shared.ServiceClients;

public sealed class ServiceClientOptions
{
    public required string ServiceName { get; init; }
    public required Uri BaseUrl { get; init; }
    public required TimeSpan Timeout { get; init; }
    public required int RetryCount { get; init; }
    public required string InternalApiKey { get; init; }
    public TimeSpan RetryBaseDelay { get; init; } = TimeSpan.FromMilliseconds(200);
}

/// <summary>Result of a cross-service call that produced an HTTP answer (2xx or 4xx).</summary>
public sealed class ServiceResponse<T>
{
    public required HttpStatusCode StatusCode { get; init; }
    public T? Value { get; init; }
    public ProblemDetails? Problem { get; init; }

    public bool IsSuccess => (int)StatusCode is >= 200 and < 300;
    public bool IsNotFound => StatusCode == HttpStatusCode.NotFound;

    /// <summary>The upstream's human readable reason, if it sent one.</summary>
    public string? Detail => Problem?.Detail ?? Problem?.Title;
}

/// <summary>
/// Base class for every cross-backend HTTP call. It owns:
///  - per-attempt timeouts (LITTLENEST_HTTP_TIMEOUT_SECONDS),
///  - retries with exponential backoff + jitter for idempotent requests only (GET/HEAD/PUT/DELETE)
///    on connection failures, timeouts and 502/503/504 (LITTLENEST_HTTP_RETRY_COUNT),
///  - internal API key + optional forwarding of the caller's JWT,
///  - structured logs for every attempt, and
///  - mapping of failures to <see cref="ServiceCallException"/> (→ 502/503/504 problem responses).
/// 4xx answers are returned to the caller, which decides what they mean for its own API.
/// </summary>
public abstract class ServiceClientBase
{
    private static readonly HashSet<HttpStatusCode> TransientStatuses = new()
    {
        HttpStatusCode.BadGateway,
        HttpStatusCode.ServiceUnavailable,
        HttpStatusCode.GatewayTimeout
    };

    private readonly HttpClient _http;
    private readonly ServiceClientOptions _options;
    private readonly IHttpContextAccessor _accessor;
    private readonly ILogger _logger;

    protected ServiceClientBase(HttpClient http, ServiceClientOptions options, IHttpContextAccessor accessor, ILogger logger)
    {
        _http = http;
        _options = options;
        _accessor = accessor;
        _logger = logger;
        _http.BaseAddress = options.BaseUrl;
        // Timeouts are enforced per attempt below; HttpClient's own timeout would cut retries short.
        _http.Timeout = System.Threading.Timeout.InfiniteTimeSpan;
    }

    protected Task<ServiceResponse<T>> GetAsync<T>(string path, bool forwardUserToken, CancellationToken ct) =>
        SendAsync<T>(HttpMethod.Get, path, body: null, forwardUserToken, ct);

    protected Task<ServiceResponse<T>> PostAsync<T>(string path, object body, bool forwardUserToken, CancellationToken ct) =>
        SendAsync<T>(HttpMethod.Post, path, body, forwardUserToken, ct);

    protected async Task<ServiceResponse<T>> SendAsync<T>(
        HttpMethod method,
        string path,
        object? body,
        bool forwardUserToken,
        CancellationToken ct)
    {
        var idempotent = method == HttpMethod.Get || method == HttpMethod.Head || method == HttpMethod.Put || method == HttpMethod.Delete;
        var maxAttempts = idempotent ? _options.RetryCount + 1 : 1;
        var userToken = forwardUserToken ? ExtractBearerToken() : null;

        for (var attempt = 1; ; attempt++)
        {
            using var request = new HttpRequestMessage(method, path.TrimStart('/'));
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            request.Headers.TryAddWithoutValidation(InternalApiKey.HeaderName, _options.InternalApiKey);
            if (userToken != null)
            {
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", userToken);
            }

            if (body != null)
            {
                request.Content = JsonContent.Create(body, options: LittleNestJson.Options);
            }

            using var attemptCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            attemptCts.CancelAfter(_options.Timeout);
            var started = Stopwatch.GetTimestamp();

            HttpResponseMessage response;
            try
            {
                response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, attemptCts.Token);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                throw; // the caller (or its client) gave up: not a dependency failure
            }
            catch (OperationCanceledException ex)
            {
                LogAttempt(LogLevel.Warning, method, path, attempt, maxAttempts, started, null, "timeout");
                if (attempt < maxAttempts)
                {
                    await DelayBeforeRetryAsync(attempt, ct);
                    continue;
                }

                throw new ServiceCallException(_options.ServiceName, ServiceFailureKind.Timeout,
                    $"{method} {path} to {_options.ServiceName} timed out after {_options.Timeout.TotalSeconds:0.#}s ({attempt} attempt(s)).", null, ex);
            }
            catch (HttpRequestException ex)
            {
                LogAttempt(LogLevel.Warning, method, path, attempt, maxAttempts, started, null, "connection_failed: " + ex.Message);
                if (attempt < maxAttempts)
                {
                    await DelayBeforeRetryAsync(attempt, ct);
                    continue;
                }

                throw new ServiceCallException(_options.ServiceName, ServiceFailureKind.Unavailable,
                    $"{method} {path} to {_options.ServiceName} failed: {ex.Message} ({attempt} attempt(s)).", null, ex);
            }

            using (response)
            {
                var status = response.StatusCode;
                if (TransientStatuses.Contains(status) && attempt < maxAttempts)
                {
                    LogAttempt(LogLevel.Warning, method, path, attempt, maxAttempts, started, (int)status, "transient_status");
                    await DelayBeforeRetryAsync(attempt, ct);
                    continue;
                }

                var level = (int)status >= 500 ? LogLevel.Error : (int)status >= 400 ? LogLevel.Warning : LogLevel.Information;
                LogAttempt(level, method, path, attempt, maxAttempts, started, (int)status, "completed");

                if (status is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden &&
                    response.Headers.Contains(InternalApiKey.RejectedHeader))
                {
                    throw new ServiceCallException(_options.ServiceName, ServiceFailureKind.AuthenticationMismatch,
                        $"{_options.ServiceName} rejected the internal API key. Check that LITTLENEST_INTERNAL_API_KEY is identical for both services.",
                        (int)status);
                }

                if ((int)status >= 500)
                {
                    throw new ServiceCallException(_options.ServiceName,
                        status == HttpStatusCode.ServiceUnavailable ? ServiceFailureKind.Unavailable
                        : status == HttpStatusCode.GatewayTimeout ? ServiceFailureKind.Timeout
                        : ServiceFailureKind.UpstreamError,
                        $"{method} {path} to {_options.ServiceName} returned {(int)status}.", (int)status);
                }

                return await ReadAsync<T>(response, method, path, ct);
            }
        }
    }

    private async Task<ServiceResponse<T>> ReadAsync<T>(HttpResponseMessage response, HttpMethod method, string path, CancellationToken ct)
    {
        var status = response.StatusCode;
        var hasBody = response.Content.Headers.ContentLength is null or > 0 && status != HttpStatusCode.NoContent;
        try
        {
            if (response.IsSuccessStatusCode)
            {
                var value = hasBody ? await response.Content.ReadFromJsonAsync<T>(LittleNestJson.Options, ct) : default;
                return new ServiceResponse<T> { StatusCode = status, Value = value };
            }

            ProblemDetails? problem = null;
            if (hasBody)
            {
                problem = await response.Content.ReadFromJsonAsync<ProblemDetails>(LittleNestJson.Options, ct);
            }

            return new ServiceResponse<T> { StatusCode = status, Problem = problem };
        }
        catch (JsonException ex)
        {
            throw new ServiceCallException(_options.ServiceName, ServiceFailureKind.UpstreamError,
                $"{method} {path} to {_options.ServiceName} returned an unreadable body ({(int)status}).", (int)status, ex);
        }
    }

    private string? ExtractBearerToken()
    {
        var header = _accessor.HttpContext?.Request.Headers.Authorization.ToString();
        return header != null && header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
            ? header["Bearer ".Length..].Trim()
            : null;
    }

    private async Task DelayBeforeRetryAsync(int attempt, CancellationToken ct)
    {
        var backoff = _options.RetryBaseDelay.TotalMilliseconds * Math.Pow(2, attempt - 1);
        var jitter = Random.Shared.NextDouble() * _options.RetryBaseDelay.TotalMilliseconds;
        await Task.Delay(TimeSpan.FromMilliseconds(backoff + jitter), ct);
    }

    private void LogAttempt(LogLevel level, HttpMethod method, string path, int attempt, int maxAttempts, long started, int? status, string outcome)
    {
        _logger.Log(level,
            "Service call {TargetService} {Method} {Path} attempt {Attempt}/{MaxAttempts} -> {StatusCode} {Outcome} in {ElapsedMs:0.0} ms",
            _options.ServiceName, method.Method, path, attempt, maxAttempts, status, outcome,
            Stopwatch.GetElapsedTime(started).TotalMilliseconds);
    }
}
