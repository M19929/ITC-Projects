namespace LittleNest.Shared.Errors;

/// <summary>
/// Stable, machine-readable error codes returned in the "code" field of every error response.
/// Frontends should branch on these (not on the human-readable "detail").
/// </summary>
public static class ApiErrorCodes
{
    public const string ValidationFailed = "validation_failed";
    public const string BadRequest = "bad_request";
    public const string Unauthorized = "unauthorized";
    public const string InvalidCredentials = "invalid_credentials";
    /// <summary>The session cannot be renewed (too old, password changed, account removed): sign in again.</summary>
    public const string SessionExpired = "session_expired";
    public const string InvalidInternalKey = "invalid_internal_key";
    public const string Forbidden = "forbidden";
    public const string NotFound = "not_found";
    public const string MethodNotAllowed = "method_not_allowed";
    public const string Conflict = "conflict";
    public const string PayloadTooLarge = "payload_too_large";
    public const string UnsupportedMediaType = "unsupported_media_type";
    public const string TooManyRequests = "too_many_requests";
    public const string UpstreamUnavailable = "upstream_unavailable";
    public const string UpstreamTimeout = "upstream_timeout";
    public const string UpstreamError = "upstream_error";
    public const string InternalError = "internal_error";

    public static string ForStatus(int status) => status switch
    {
        400 => BadRequest,
        401 => Unauthorized,
        403 => Forbidden,
        404 => NotFound,
        405 => MethodNotAllowed,
        409 => Conflict,
        413 => PayloadTooLarge,
        415 => UnsupportedMediaType,
        429 => TooManyRequests,
        502 => UpstreamError,
        503 => UpstreamUnavailable,
        504 => UpstreamTimeout,
        >= 500 => InternalError,
        _ => BadRequest
    };
}
