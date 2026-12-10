using LittleNest.Identity.BLL.Common;
using LittleNest.Shared.Api;
using LittleNest.Shared.Auth;
using LittleNest.Shared.Errors;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Api;

[Authorize(AuthenticationSchemes = LittleNestAuth.ApiScheme)]
public abstract class IdentityApiControllerBase : ApiControllerBase
{
    /// <summary>Maps a failed business result to the standard problem response.</summary>
    protected ObjectResult Failure(ServiceResult result) => result.ErrorKind switch
    {
        ServiceErrorKind.NotFound => NotFoundProblem(result.Error!),
        ServiceErrorKind.Conflict => ConflictProblem(result.Error!),
        ServiceErrorKind.Forbidden => ForbiddenProblem(result.Error!),
        _ => ProblemResult(400, result.Error ?? "The request is not valid.", ApiErrorCodes.ValidationFailed, "Validation failed")
    };
}
