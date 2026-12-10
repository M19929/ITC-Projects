namespace LittleNest.Shared.Configuration;

/// <summary>
/// Reads and validates environment variables, collecting every problem so startup
/// can fail once with a complete, actionable list instead of one error at a time.
/// </summary>
public sealed class EnvReader
{
    private readonly Func<string, string?> _get;
    private readonly List<string> _errors = new();

    public EnvReader(Func<string, string?>? get = null)
    {
        _get = get ?? Environment.GetEnvironmentVariable;
    }

    public IReadOnlyList<string> Errors => _errors;

    /// <summary>Marker used by every secret placeholder in .env.example; a value that still has it is refused.</summary>
    public const string PlaceholderMarker = "CHANGE_ME";

    public string Required(string name, int minLength = 1)
    {
        var value = _get(name);
        if (string.IsNullOrWhiteSpace(value))
        {
            _errors.Add($"{name} is required but was not set.");
            return string.Empty;
        }

        if (value.Length < minLength)
        {
            _errors.Add($"{name} must be at least {minLength} characters long.");
        }

        if (value.Contains(PlaceholderMarker, StringComparison.Ordinal))
        {
            _errors.Add($"{name} still contains the '{PlaceholderMarker}' placeholder from .env.example. Set a real value.");
        }

        return value.Trim();
    }

    public string? Optional(string name)
    {
        var value = _get(name);
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    public Uri RequiredUrl(string name)
    {
        var value = Required(name);
        if (value.Length == 0)
        {
            return new Uri("http://invalid.local/");
        }

        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
        {
            _errors.Add($"{name} must be an absolute http(s) URL, got '{value}'.");
            return new Uri("http://invalid.local/");
        }

        // Normalise to a trailing slash so relative paths combine predictably.
        return new Uri(uri.AbsoluteUri.TrimEnd('/') + "/");
    }

    public int Int(string name, int defaultValue, int min, int max)
    {
        var value = _get(name);
        if (string.IsNullOrWhiteSpace(value))
        {
            return defaultValue;
        }

        if (!int.TryParse(value.Trim(), out var parsed) || parsed < min || parsed > max)
        {
            _errors.Add($"{name} must be an integer between {min} and {max}, got '{value}'.");
            return defaultValue;
        }

        return parsed;
    }

    public bool Bool(string name, bool defaultValue)
    {
        var value = _get(name);
        if (string.IsNullOrWhiteSpace(value))
        {
            return defaultValue;
        }

        switch (value.Trim().ToLowerInvariant())
        {
            case "true" or "1" or "yes":
                return true;
            case "false" or "0" or "no":
                return false;
            default:
                _errors.Add($"{name} must be true or false, got '{value}'.");
                return defaultValue;
        }
    }

    public IReadOnlyList<string> List(string name)
    {
        var value = _get(name);
        if (string.IsNullOrWhiteSpace(value))
        {
            return Array.Empty<string>();
        }

        return value.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(v => v.TrimEnd('/'))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public void Fail(string error) => _errors.Add(error);

    public void ThrowIfInvalid(string serviceName)
    {
        if (_errors.Count == 0)
        {
            return;
        }

        throw new ConfigurationValidationException(serviceName, _errors);
    }
}

public sealed class ConfigurationValidationException : Exception
{
    public ConfigurationValidationException(string serviceName, IReadOnlyList<string> errors)
        : base($"{serviceName} cannot start because its configuration is invalid:{Environment.NewLine}" +
               string.Join(Environment.NewLine, errors.Select(e => "  - " + e)) + Environment.NewLine +
               "Copy .env.example to .env (repository root) and fill in the missing values.")
    {
        Errors = errors;
    }

    public IReadOnlyList<string> Errors { get; }
}
