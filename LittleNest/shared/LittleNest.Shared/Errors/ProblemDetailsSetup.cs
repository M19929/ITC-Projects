using System.Diagnostics;
using LittleNest.Shared.Http;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Shared.Errors;

public static class ProblemDetailsSetup
{
    /// <summary>
    /// Every error response (validation, 401/403 challenges, 404 routes, exceptions, explicit Problem())
    /// passes through here so they all share one shape:
    /// { type, title, status, detail, instance, code, traceId, correlationId, errors? }.
    /// </summary>
    public static void Customize(ProblemDetailsContext context)
    {
        var problem = context.ProblemDetails;
        var http = context.HttpContext;
        var status = problem.Status ?? http.Response.StatusCode;
        problem.Status = status;
        problem.Instance ??= http.Request.Path.Value;
        problem.Type ??= $"https://httpstatuses.io/{status}";
        // Statuses without a built-in client-error mapping (e.g. 429) would otherwise have no title.
        if (string.IsNullOrEmpty(problem.Title)) problem.Title = Microsoft.AspNetCore.WebUtilities.ReasonPhrases.GetReasonPhrase(status);

        if (!problem.Extensions.ContainsKey("code"))
        {
            problem.Extensions["code"] = problem is ValidationProblemDetails
                ? ApiErrorCodes.ValidationFailed
                : ApiErrorCodes.ForStatus(status);
        }

        problem.Extensions["traceId"] = Activity.Current?.Id ?? http.TraceIdentifier;
        problem.Extensions["correlationId"] = CorrelationId.Get(http);

        if (problem.Detail == null)
        {
            problem.Detail = status switch
            {
                401 => "Authentication is required. Send 'Authorization: Bearer <accessToken>'.",
                403 => "You do not have permission to perform this action.",
                404 => "The requested resource was not found.",
                405 => "This HTTP method is not allowed for this endpoint.",
                415 => "Unsupported content type. Send 'Content-Type: application/json'.",
                _ => problem.Detail
            };
        }
    }
}
