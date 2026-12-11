using LittleNest.Shared.ServiceClients;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace LittleNest.Shared.Errors;

/// <summary>
/// Last line of defence: converts any unhandled exception on API routes into a problem+json response
/// with a stable code, and never leaks stack traces or SQL details to clients.
/// Non-API (legacy MVC) routes are left to the MVC error page.
/// </summary>
public sealed class GlobalExceptionHandler : IExceptionHandler
{
    private readonly IProblemDetailsService _problemDetails;
    private readonly ILogger<GlobalExceptionHandler> _logger;

    public GlobalExceptionHandler(IProblemDetailsService problemDetails, ILogger<GlobalExceptionHandler> logger)
    {
        _problemDetails = problemDetails;
        _logger = logger;
    }

    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        if (!ApiPaths.IsApi(context.Request.Path))
        {
            _logger.LogError(exception, "Unhandled exception on {Path}", context.Request.Path.Value);
            return false;
        }

        if (exception is OperationCanceledException && context.RequestAborted.IsCancellationRequested)
        {
            _logger.LogInformation("Request {Path} was cancelled by the client.", context.Request.Path.Value);
            context.Response.StatusCode = 499;
            return true;
        }

        int status;
        string code;
        string title;
        string detail;

        switch (exception)
        {
            case ServiceCallException sce:
                status = sce.HttpStatus;
                code = sce.ErrorCode;
                title = "Dependent service failure";
                detail = sce.PublicMessage;
                _logger.LogError(exception,
                    "Cross-service call to {Service} failed: {Kind} (upstream status {UpstreamStatus})",
                    sce.ServiceName, sce.Kind, sce.UpstreamStatus);
                break;
            case BadHttpRequestException bad:
                status = bad.StatusCode;
                code = ApiErrorCodes.ForStatus(bad.StatusCode);
                title = "Bad request";
                detail = bad.StatusCode == 413 ? "The request body is too large." : "The request could not be read.";
                _logger.LogWarning(exception, "Rejected malformed request {Path}", context.Request.Path.Value);
                break;
            case var _ when DbErrors.IsConstraintViolation(exception):
                status = StatusCodes.Status409Conflict;
                code = ApiErrorCodes.Conflict;
                title = "Conflict";
                detail = "The change conflicts with the current data (for example, the item just sold out). Refresh and try again.";
                _logger.LogWarning(exception, "Database constraint rejected {Method} {Path}", context.Request.Method, context.Request.Path.Value);
                break;
            case var _ when DbErrors.IsConcurrencyConflict(exception):
                status = StatusCodes.Status409Conflict;
                code = ApiErrorCodes.Conflict;
                title = "Conflict";
                detail = "Another request changed the same data at the same moment. Nothing was saved: please try again.";
                _logger.LogWarning(exception, "Concurrency conflict (deadlock, lock timeout or stale row) on {Method} {Path}", context.Request.Method, context.Request.Path.Value);
                break;
            default:
                status = StatusCodes.Status500InternalServerError;
                code = ApiErrorCodes.InternalError;
                title = "Internal server error";
                detail = "An unexpected error occurred. Quote the correlationId when reporting this problem.";
                _logger.LogError(exception, "Unhandled exception on {Method} {Path}", context.Request.Method, context.Request.Path.Value);
                break;
        }

        context.Response.StatusCode = status;
        var problem = new ProblemDetails { Status = status, Title = title, Detail = detail };
        problem.Extensions["code"] = code;

        return await _problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            ProblemDetails = problem,
            Exception = exception
        });
    }
}

internal static class DbErrors
{
    // SQL Server: 547 = CHECK/FOREIGN KEY violation, 2601/2627 = duplicate key. Matched by name so the shared
    // library does not depend on EF Core or SqlClient.
    private static readonly int[] ConflictNumbers = [547, 2601, 2627];

    // 1205 = chosen as deadlock victim, 1222 = lock request timeout: the transaction was rolled back and the
    // same request can simply be retried.
    private static readonly int[] ConcurrencyNumbers = [1205, 1222];

    public static bool IsConstraintViolation(Exception? ex) => HasSqlError(ex, ConflictNumbers);

    /// <summary>Deadlock victim, lock timeout, or EF Core's DbUpdateConcurrencyException (row changed or gone).</summary>
    public static bool IsConcurrencyConflict(Exception? ex)
    {
        for (var e = ex; e != null; e = e.InnerException)
        {
            if (e.GetType().Name == "DbUpdateConcurrencyException")
            {
                return true;
            }
        }
        return HasSqlError(ex, ConcurrencyNumbers);
    }

    private static bool HasSqlError(Exception? ex, int[] numbers)
    {
        for (var e = ex; e != null; e = e.InnerException)
        {
            if (e.GetType().Name == "SqlException" && e.GetType().GetProperty("Number")?.GetValue(e) is int n && numbers.Contains(n))
            {
                return true;
            }
        }
        return false;
    }
}

public static class ApiPaths
{
    public static bool IsApi(PathString path) =>
        path.StartsWithSegments("/api") || path.StartsWithSegments("/internal") || path.StartsWithSegments("/health");
}
