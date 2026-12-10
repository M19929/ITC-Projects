using System.Diagnostics;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace LittleNest.Shared.Http;

public static partial class CorrelationId
{
    public const string HeaderName = "X-Correlation-ID";
    private const string ItemKey = "LittleNest.CorrelationId";

    [GeneratedRegex("^[A-Za-z0-9._-]{1,64}$")]
    private static partial Regex ValidPattern();

    /// <summary>Accepts a caller supplied id only if it is short and safe to log; otherwise null.</summary>
    public static string? Sanitize(string? value) =>
        !string.IsNullOrWhiteSpace(value) && ValidPattern().IsMatch(value) ? value : null;

    public static string Get(HttpContext context) =>
        context.Items.TryGetValue(ItemKey, out var value) && value is string id ? id : context.TraceIdentifier;

    internal static void Set(HttpContext context, string id) => context.Items[ItemKey] = id;
}

/// <summary>
/// Reads or creates X-Correlation-ID, echoes it on the response, and opens a logging scope so every
/// log line written while handling the request (including service-client calls) carries the id.
/// </summary>
public sealed class CorrelationIdMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<CorrelationIdMiddleware> _logger;

    public CorrelationIdMiddleware(RequestDelegate next, ILogger<CorrelationIdMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        var id = CorrelationId.Sanitize(context.Request.Headers[CorrelationId.HeaderName].ToString())
                 ?? Guid.NewGuid().ToString("N");
        CorrelationId.Set(context, id);
        context.Response.OnStarting(() =>
        {
            context.Response.Headers[CorrelationId.HeaderName] = id;
            return Task.CompletedTask;
        });

        using (_logger.BeginScope(new Dictionary<string, object> { ["CorrelationId"] = id }))
        {
            var started = Stopwatch.GetTimestamp();
            try
            {
                await _next(context);
            }
            finally
            {
                var elapsedMs = Stopwatch.GetElapsedTime(started).TotalMilliseconds;
                var level = context.Response.StatusCode >= 500 ? LogLevel.Error
                    : context.Response.StatusCode >= 400 ? LogLevel.Warning
                    : LogLevel.Information;
                if (!context.Request.Path.StartsWithSegments("/health"))
                {
                    _logger.Log(level,
                        "HTTP {Method} {Path} responded {StatusCode} in {ElapsedMs:0.0} ms",
                        context.Request.Method,
                        context.Request.Path.Value,
                        context.Response.StatusCode,
                        elapsedMs);
                }
            }
        }
    }
}

/// <summary>Propagates the current request's correlation id to outgoing service-to-service calls.</summary>
public sealed class CorrelationIdPropagationHandler : DelegatingHandler
{
    private readonly IHttpContextAccessor _accessor;

    public CorrelationIdPropagationHandler(IHttpContextAccessor accessor)
    {
        _accessor = accessor;
    }

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var context = _accessor.HttpContext;
        if (context != null && !request.Headers.Contains(CorrelationId.HeaderName))
        {
            request.Headers.TryAddWithoutValidation(CorrelationId.HeaderName, CorrelationId.Get(context));
        }

        return base.SendAsync(request, cancellationToken);
    }
}
