using LittleNest.Shared.Errors;
using Microsoft.AspNetCore.Http;

namespace LittleNest.Shared.Http;

/// <summary>
/// Baseline security headers on every response of both services.
/// JSON/health endpoints get a lock-down CSP (they never render HTML); product images may be embedded by
/// the storefront on another origin; the legacy MVC pages keep their own scripts working (no CSP added).
/// HSTS is added separately (UseHsts) when LITTLENEST_ENFORCE_HTTPS=true.
/// </summary>
public sealed class SecurityHeadersMiddleware
{
    private readonly RequestDelegate _next;

    public SecurityHeadersMiddleware(RequestDelegate next) => _next = next;

    public Task InvokeAsync(HttpContext context)
    {
        var path = context.Request.Path;
        context.Response.OnStarting(() =>
        {
            var headers = context.Response.Headers;
            headers["X-Content-Type-Options"] = "nosniff";
            headers["X-Frame-Options"] = "DENY";
            headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=()";
            if (ApiPaths.IsApi(path))
            {
                headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'";
                // Personal data (anything requested with a token) must never be stored by browsers or proxies.
                if (context.Request.Headers.Authorization.Count > 0 && headers.CacheControl.Count == 0)
                {
                    headers.CacheControl = "no-store";
                }
            }
            else if (path.StartsWithSegments("/images"))
            {
                // Product photos are shown by the React storefront, which runs on a different origin.
                headers["Cross-Origin-Resource-Policy"] = "cross-origin";
            }

            return Task.CompletedTask;
        });
        return _next(context);
    }
}
