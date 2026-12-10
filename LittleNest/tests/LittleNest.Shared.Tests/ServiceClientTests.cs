using System.Net;
using System.Text;
using LittleNest.Shared.Auth;
using LittleNest.Shared.ServiceClients;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;

namespace LittleNest.Shared.Tests;

/// <summary>Programmable handler: each call pops the next behaviour.</summary>
internal sealed class ScriptedHandler : HttpMessageHandler
{
    private readonly Queue<Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>>> _script = new();
    public List<HttpRequestMessage> Requests { get; } = new();

    public ScriptedHandler Respond(HttpStatusCode status, string? json = null, Action<HttpResponseMessage>? configure = null)
    {
        _script.Enqueue((_, _) =>
        {
            var response = new HttpResponseMessage(status);
            if (json != null)
            {
                response.Content = new StringContent(json, Encoding.UTF8, "application/json");
            }
            configure?.Invoke(response);
            return Task.FromResult(response);
        });
        return this;
    }

    public ScriptedHandler Refuse()
    {
        _script.Enqueue((_, _) => throw new HttpRequestException("Connection refused (localhost:5101)"));
        return this;
    }

    public ScriptedHandler Hang()
    {
        _script.Enqueue(async (_, ct) =>
        {
            await Task.Delay(Timeout.Infinite, ct);
            throw new InvalidOperationException("unreachable");
        });
        return this;
    }

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        Requests.Add(request);
        if (_script.Count == 0)
        {
            throw new InvalidOperationException($"Unexpected extra call #{Requests.Count}");
        }
        return _script.Dequeue()(request, ct);
    }
}

internal sealed record Thing(int Id, string Name);

internal sealed class TestClient : ServiceClientBase
{
    public TestClient(HttpClient http, ServiceClientOptions options, IHttpContextAccessor accessor)
        : base(http, options, accessor, NullLogger.Instance) { }

    public Task<ServiceResponse<Thing>> Get(bool forward = false, CancellationToken ct = default) => GetAsync<Thing>("things/1", forward, ct);
    public Task<ServiceResponse<Thing>> Post(CancellationToken ct = default) => PostAsync<Thing>("things", new { name = "x" }, false, ct);
}

public class ServiceClientTests
{
    private const string Key = "kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk";

    private static (TestClient Client, ScriptedHandler Handler) Create(int retries = 2, double timeoutSeconds = 5, string? bearer = null)
    {
        var handler = new ScriptedHandler();
        var context = new DefaultHttpContext();
        if (bearer != null)
        {
            context.Request.Headers.Authorization = "Bearer " + bearer;
        }

        var client = new TestClient(new HttpClient(handler), new ServiceClientOptions
        {
            ServiceName = "identity",
            BaseUrl = new Uri("http://localhost:5101/"),
            Timeout = TimeSpan.FromSeconds(timeoutSeconds),
            RetryCount = retries,
            InternalApiKey = Key,
            RetryBaseDelay = TimeSpan.FromMilliseconds(1)
        }, new HttpContextAccessor { HttpContext = context });
        return (client, handler);
    }

    [Fact]
    public async Task Success_deserializes_camelCase_json_and_sends_internal_key()
    {
        var (client, handler) = Create();
        handler.Respond(HttpStatusCode.OK, """{"id":1,"name":"Ann"}""");

        var result = await client.Get();

        Assert.True(result.IsSuccess);
        Assert.Equal(new Thing(1, "Ann"), result.Value);
        var request = Assert.Single(handler.Requests);
        Assert.Equal("http://localhost:5101/things/1", request.RequestUri!.ToString());
        Assert.Equal(Key, request.Headers.GetValues(InternalApiKey.HeaderName).Single());
        Assert.Null(request.Headers.Authorization);
    }

    [Fact]
    public async Task User_jwt_is_forwarded_only_when_requested()
    {
        var (client, handler) = Create(bearer: "user.jwt.token");
        handler.Respond(HttpStatusCode.OK, """{"id":1,"name":"Ann"}""").Respond(HttpStatusCode.OK, """{"id":1,"name":"Ann"}""");

        await client.Get(forward: true);
        await client.Get(forward: false);

        Assert.Equal("Bearer user.jwt.token", handler.Requests[0].Headers.Authorization!.ToString());
        Assert.Null(handler.Requests[1].Headers.Authorization);
    }

    [Fact]
    public async Task Get_is_retried_on_transient_503_then_succeeds()
    {
        var (client, handler) = Create(retries: 2);
        handler.Respond(HttpStatusCode.ServiceUnavailable).Respond(HttpStatusCode.BadGateway).Respond(HttpStatusCode.OK, """{"id":1,"name":"Ann"}""");

        var result = await client.Get();

        Assert.True(result.IsSuccess);
        Assert.Equal(3, handler.Requests.Count);
    }

    [Fact]
    public async Task Get_gives_up_after_retries_with_unavailable_503()
    {
        var (client, handler) = Create(retries: 2);
        handler.Refuse().Refuse().Refuse();

        var ex = await Assert.ThrowsAsync<ServiceCallException>(() => client.Get());

        Assert.Equal(ServiceFailureKind.Unavailable, ex.Kind);
        Assert.Equal(503, ex.HttpStatus);
        Assert.Equal("upstream_unavailable", ex.ErrorCode);
        Assert.Equal(3, handler.Requests.Count);
    }

    [Fact]
    public async Task Post_is_never_retried()
    {
        var (client, handler) = Create(retries: 3);
        handler.Refuse();

        var ex = await Assert.ThrowsAsync<ServiceCallException>(() => client.Post());

        Assert.Equal(ServiceFailureKind.Unavailable, ex.Kind);
        Assert.Single(handler.Requests);
    }

    [Fact]
    public async Task Hanging_upstream_times_out_per_attempt_with_504()
    {
        var (client, handler) = Create(retries: 1, timeoutSeconds: 0.2);
        handler.Hang().Hang();

        var started = DateTime.UtcNow;
        var ex = await Assert.ThrowsAsync<ServiceCallException>(() => client.Get());

        Assert.Equal(ServiceFailureKind.Timeout, ex.Kind);
        Assert.Equal(504, ex.HttpStatus);
        Assert.Equal("upstream_timeout", ex.ErrorCode);
        Assert.Equal(2, handler.Requests.Count);
        Assert.True(DateTime.UtcNow - started < TimeSpan.FromSeconds(3));
    }

    [Fact]
    public async Task Caller_cancellation_is_not_reported_as_a_dependency_failure()
    {
        var (client, handler) = Create();
        handler.Hang();
        using var cts = new CancellationTokenSource(TimeSpan.FromMilliseconds(100));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => client.Get(ct: cts.Token));
    }

    [Fact]
    public async Task Client_errors_are_returned_with_problem_details_and_not_retried()
    {
        var (client, handler) = Create();
        handler.Respond(HttpStatusCode.NotFound, """{"title":"Not Found","status":404,"detail":"Address not found."}""");

        var result = await client.Get();

        Assert.True(result.IsNotFound);
        Assert.Equal("Address not found.", result.Detail);
        Assert.Single(handler.Requests);
    }

    [Fact]
    public async Task Persistent_500_maps_to_upstream_error_502()
    {
        var (client, handler) = Create(retries: 2);
        handler.Respond(HttpStatusCode.InternalServerError);

        var ex = await Assert.ThrowsAsync<ServiceCallException>(() => client.Get());

        Assert.Equal(ServiceFailureKind.UpstreamError, ex.Kind);
        Assert.Equal(502, ex.HttpStatus);
        Assert.Single(handler.Requests); // 500 is not transient
    }

    [Fact]
    public async Task Rejected_internal_key_is_reported_as_configuration_mismatch()
    {
        var (client, handler) = Create();
        handler.Respond(HttpStatusCode.Unauthorized, """{"status":401}""",
            r => r.Headers.Add(InternalApiKey.RejectedHeader, "true"));

        var ex = await Assert.ThrowsAsync<ServiceCallException>(() => client.Get());

        Assert.Equal(ServiceFailureKind.AuthenticationMismatch, ex.Kind);
        Assert.Contains("LITTLENEST_INTERNAL_API_KEY", ex.Message);
    }

    [Fact]
    public async Task Non_json_success_body_maps_to_upstream_error()
    {
        var (client, handler) = Create();
        handler.Respond(HttpStatusCode.OK, "<html>proxy error</html>");

        var ex = await Assert.ThrowsAsync<ServiceCallException>(() => client.Get());
        Assert.Equal(ServiceFailureKind.UpstreamError, ex.Kind);
    }
}
