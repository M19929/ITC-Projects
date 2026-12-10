using LittleNest.Shared.Auth;
using LittleNest.Shared.Errors;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Shared.Api;

/// <summary>
/// Base for every JSON API controller in both services: JSON in/out, automatic 400 validation problems,
/// no antiforgery (JWT bearer APIs are not cookie-authenticated), and helpers that emit problem+json
/// with stable error codes.
/// </summary>
// No [Produces("application/json")]: that result filter overwrites ObjectResult.ContentTypes and would turn
// every application/problem+json error into application/json. JSON is still the only output formatter used.
[ApiController]
[IgnoreAntiforgeryToken]
public abstract class ApiControllerBase : ControllerBase
{
    protected int CurrentUserId => User.GetUserId();

    protected ObjectResult ProblemResult(int status, string detail, string? code = null, string? title = null)
    {
        var problem = ProblemDetailsFactory.CreateProblemDetails(HttpContext, status, title, detail: detail);
        problem.Extensions["code"] = code ?? ApiErrorCodes.ForStatus(status);
        return new ObjectResult(problem)
        {
            StatusCode = status,
            ContentTypes = { "application/problem+json" }
        };
    }

    protected ObjectResult BadRequestProblem(string detail, string? code = null) => ProblemResult(400, detail, code ?? ApiErrorCodes.BadRequest);

    protected ObjectResult NotFoundProblem(string detail) => ProblemResult(404, detail, ApiErrorCodes.NotFound);

    protected ObjectResult ConflictProblem(string detail) => ProblemResult(409, detail, ApiErrorCodes.Conflict);

    protected ObjectResult ForbiddenProblem(string detail) => ProblemResult(403, detail, ApiErrorCodes.Forbidden);

    protected ObjectResult UnauthorizedProblem(string detail, string? code = null) => ProblemResult(401, detail, code ?? ApiErrorCodes.Unauthorized);

    /// <summary>400 with field-level errors, same shape as automatic model validation.</summary>
    protected ObjectResult FieldProblem(string field, string message)
    {
        ModelState.AddModelError(field, message);
        var problem = ProblemDetailsFactory.CreateValidationProblemDetails(HttpContext, ModelState, 400, detail: message);
        return new ObjectResult(problem)
        {
            StatusCode = 400,
            ContentTypes = { "application/problem+json" }
        };
    }
}
