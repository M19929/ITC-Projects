namespace LittleNest.Identity.BLL.Common;

/// <summary>Why an operation failed, so API controllers can choose the HTTP status without parsing messages.</summary>
public enum ServiceErrorKind
{
    None,
    Validation,
    NotFound,
    Conflict,
    Forbidden
}

public class ServiceResult
{
    public bool Succeeded { get; init; }
    public string? Error { get; init; }
    public ServiceErrorKind ErrorKind { get; init; }

    public static ServiceResult Ok() => new() { Succeeded = true };

    public static ServiceResult Fail(string error) => new() { Succeeded = false, Error = error, ErrorKind = ServiceErrorKind.Validation };

    public static ServiceResult NotFound(string error) => new() { Succeeded = false, Error = error, ErrorKind = ServiceErrorKind.NotFound };

    public static ServiceResult Conflict(string error) => new() { Succeeded = false, Error = error, ErrorKind = ServiceErrorKind.Conflict };

    public static ServiceResult Forbidden(string error) => new() { Succeeded = false, Error = error, ErrorKind = ServiceErrorKind.Forbidden };
}

public class ServiceResult<T> : ServiceResult
{
    public T? Data { get; init; }

    public static ServiceResult<T> Ok(T data) => new() { Succeeded = true, Data = data };

    public static new ServiceResult<T> Fail(string error) => new() { Succeeded = false, Error = error, ErrorKind = ServiceErrorKind.Validation };

    public static new ServiceResult<T> NotFound(string error) => new() { Succeeded = false, Error = error, ErrorKind = ServiceErrorKind.NotFound };

    public static new ServiceResult<T> Conflict(string error) => new() { Succeeded = false, Error = error, ErrorKind = ServiceErrorKind.Conflict };
}
