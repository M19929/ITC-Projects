using LittleNest.Shared.Errors;

namespace LittleNest.Shared.ServiceClients;

public enum ServiceFailureKind
{
    /// <summary>Connection refused / DNS failure / socket error: the other service is down or unreachable.</summary>
    Unavailable,

    /// <summary>The other service did not answer within the configured timeout.</summary>
    Timeout,

    /// <summary>The other service answered 5xx (after retries) or with an unreadable body.</summary>
    UpstreamError,

    /// <summary>The other service rejected our credentials (401/403): JWT or internal key settings differ.</summary>
    AuthenticationMismatch
}

/// <summary>
/// Raised by service clients when a cross-service call cannot produce a usable answer.
/// The global exception handler turns it into 502/503/504 problem responses.
/// </summary>
public sealed class ServiceCallException : Exception
{
    public ServiceCallException(string serviceName, ServiceFailureKind kind, string message, int? upstreamStatus = null, Exception? inner = null)
        : base(message, inner)
    {
        ServiceName = serviceName;
        Kind = kind;
        UpstreamStatus = upstreamStatus;
    }

    public string ServiceName { get; }
    public ServiceFailureKind Kind { get; }
    public int? UpstreamStatus { get; }

    public int HttpStatus => Kind switch
    {
        ServiceFailureKind.Unavailable => 503,
        ServiceFailureKind.Timeout => 504,
        _ => 502
    };

    public string ErrorCode => Kind switch
    {
        ServiceFailureKind.Unavailable => ApiErrorCodes.UpstreamUnavailable,
        ServiceFailureKind.Timeout => ApiErrorCodes.UpstreamTimeout,
        _ => ApiErrorCodes.UpstreamError
    };

    public string PublicMessage => Kind switch
    {
        ServiceFailureKind.Unavailable => $"The {ServiceName} service is unavailable. Please try again shortly.",
        ServiceFailureKind.Timeout => $"The {ServiceName} service did not respond in time. Please try again.",
        _ => $"The {ServiceName} service returned an unexpected error."
    };
}
