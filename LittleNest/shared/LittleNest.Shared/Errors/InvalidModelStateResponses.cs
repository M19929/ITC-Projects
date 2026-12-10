using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace LittleNest.Shared.Errors;

/// <summary>
/// Replacement for [ApiController]'s automatic 400. Identical for normal validation errors, but when the request
/// body could not be read because it exceeded the server limit it answers 413 payload_too_large instead of a 400
/// with an empty field name and an internal message. (Kestrel throws BadHttpRequestException 413 while MVC reads
/// the form; MVC keeps only its message in ModelState[""], so the declared Content-Length is compared with the
/// effective body size limit instead.)
/// </summary>
public static class InvalidModelStateResponses
{
    public static IActionResult Create(ActionContext context)
    {
        var factory = context.HttpContext.RequestServices.GetRequiredService<ProblemDetailsFactory>();
        if (ExceedsBodyLimit(context.HttpContext))
        {
            var problem = factory.CreateProblemDetails(context.HttpContext, StatusCodes.Status413PayloadTooLarge,
                detail: "The request body is too large. Images must be at most the configured upload size (default 5 MB).");
            problem.Extensions["code"] = ApiErrorCodes.PayloadTooLarge;
            return new ObjectResult(problem)
            {
                StatusCode = StatusCodes.Status413PayloadTooLarge,
                ContentTypes = { "application/problem+json" }
            };
        }

        var validation = factory.CreateValidationProblemDetails(context.HttpContext, context.ModelState, StatusCodes.Status400BadRequest);
        return new BadRequestObjectResult(validation) { ContentTypes = { "application/problem+json" } };
    }

    private static bool ExceedsBodyLimit(HttpContext http)
    {
        var limit = http.Features.Get<IHttpMaxRequestBodySizeFeature>()?.MaxRequestBodySize;
        return limit != null && http.Request.ContentLength > limit;
    }
}
