namespace LittleNest.Shared.Configuration;

/// <summary>Which LittleNest service is starting; decides which variables are required.</summary>
public enum LittleNestService
{
    Identity,
    Commerce
}

/// <summary>
/// Every runtime setting of both services, read from environment variables (.env in development).
/// Nothing here has a hardcoded URL, port or secret: missing required values stop startup.
/// </summary>
public sealed class LittleNestSettings
{
    public required LittleNestService Service { get; init; }
    public required string ServiceName { get; init; }

    // Hosting
    public required string BindHost { get; init; }
    public required int Port { get; init; }
    public required bool EnforceHttps { get; init; }
    public required string LogFormat { get; init; }

    // Database
    public required string DbConnection { get; init; }
    public required bool DbAutoMigrate { get; init; }
    public required int DbCommandTimeoutSeconds { get; init; }

    // Auth
    public required JwtSettings Jwt { get; init; }
    public required string InternalApiKey { get; init; }

    // CORS
    public required IReadOnlyList<string> CorsAllowedOrigins { get; init; }

    // Service-to-service
    public required Uri IdentityBaseUrl { get; init; }
    public required Uri CommerceBaseUrl { get; init; }
    public required Uri CommercePublicUrl { get; init; }
    public required int HttpTimeoutSeconds { get; init; }
    public required int HttpRetryCount { get; init; }

    // Service specific
    public required bool EnableLegacyMvc { get; init; }
    public required int UploadMaxBytes { get; init; }

    // Abuse protection (see LoginThrottle and the "register" rate-limit policy).
    public required int LoginMaxFailures { get; init; }
    public required int RegisterPerMinutePerIp { get; init; }

    /// <summary>
    /// Reverse proxies whose X-Forwarded-For / X-Forwarded-Proto headers are trusted (LITTLENEST_TRUSTED_PROXIES).
    /// Empty (default): the headers are ignored and the TCP peer address is the client IP.
    /// </summary>
    public IReadOnlyList<System.Net.IPAddress> TrustedProxies { get; init; } = [];

    public string ListenUrl => $"http://{BindHost}:{Port}";

    public static LittleNestSettings Load(LittleNestService service, Func<string, string?>? get = null)
    {
        var env = new EnvReader(get);
        var serviceName = service == LittleNestService.Identity ? "littlenest-identity" : "littlenest-commerce";

        var identityPort = env.Int("LITTLENEST_IDENTITY_PORT", 5101, 1, 65535);
        var commercePort = env.Int("LITTLENEST_COMMERCE_PORT", 5102, 1, 65535);
        if (identityPort == commercePort)
        {
            env.Fail($"LITTLENEST_IDENTITY_PORT and LITTLENEST_COMMERCE_PORT must differ (both are {identityPort}).");
        }

        var logFormat = (env.Optional("LITTLENEST_LOG_FORMAT") ?? "json").ToLowerInvariant();
        if (logFormat is not ("json" or "simple"))
        {
            env.Fail($"LITTLENEST_LOG_FORMAT must be 'json' or 'simple', got '{logFormat}'.");
        }

        var jwt = new JwtSettings
        {
            Issuer = env.Required("LITTLENEST_JWT_ISSUER"),
            Audience = env.Required("LITTLENEST_JWT_AUDIENCE"),
            Secret = env.Required("LITTLENEST_JWT_SECRET", minLength: 32),
            LifetimeMinutes = env.Int("LITTLENEST_JWT_LIFETIME_MINUTES", 60, 5, 24 * 60),
            MaxSessionHours = env.Int("LITTLENEST_JWT_MAX_SESSION_HOURS", 24, 1, 720)
        };

        var commerceBase = env.RequiredUrl("LITTLENEST_COMMERCE_BASE_URL");
        var commercePublic = env.Optional("LITTLENEST_COMMERCE_PUBLIC_URL") == null
            ? commerceBase
            : env.RequiredUrl("LITTLENEST_COMMERCE_PUBLIC_URL");

        var origins = env.List("LITTLENEST_CORS_ALLOWED_ORIGINS");
        foreach (var origin in origins)
        {
            if (origin == "*")
            {
                env.Fail("LITTLENEST_CORS_ALLOWED_ORIGINS cannot be '*': list explicit origins (credentials are allowed).");
            }
            else if (!Uri.TryCreate(origin, UriKind.Absolute, out var o) || o.AbsolutePath != "/")
            {
                env.Fail($"LITTLENEST_CORS_ALLOWED_ORIGINS entry '{origin}' must be an origin like http://localhost:5173 (no path).");
            }
        }

        var trustedProxies = new List<System.Net.IPAddress>();
        foreach (var entry in env.List("LITTLENEST_TRUSTED_PROXIES"))
        {
            if (System.Net.IPAddress.TryParse(entry, out var address))
            {
                trustedProxies.Add(address);
            }
            else
            {
                env.Fail($"LITTLENEST_TRUSTED_PROXIES must list IP addresses (comma separated); '{entry}' is not one.");
            }
        }

        var settings = new LittleNestSettings
        {
            Service = service,
            ServiceName = serviceName,
            BindHost = env.Optional("LITTLENEST_BIND_HOST") ?? "localhost",
            Port = service == LittleNestService.Identity ? identityPort : commercePort,
            EnforceHttps = env.Bool("LITTLENEST_ENFORCE_HTTPS", false),
            LogFormat = logFormat,
            DbConnection = env.Required("LITTLENEST_DB_CONNECTION"),
            DbAutoMigrate = service == LittleNestService.Commerce && env.Bool("LITTLENEST_DB_AUTO_MIGRATE", false),
            DbCommandTimeoutSeconds = env.Int("LITTLENEST_DB_COMMAND_TIMEOUT_SECONDS", 30, 1, 600),
            Jwt = jwt,
            InternalApiKey = env.Required("LITTLENEST_INTERNAL_API_KEY", minLength: 32),
            CorsAllowedOrigins = origins,
            IdentityBaseUrl = env.RequiredUrl("LITTLENEST_IDENTITY_BASE_URL"),
            CommerceBaseUrl = commerceBase,
            CommercePublicUrl = commercePublic,
            HttpTimeoutSeconds = env.Int("LITTLENEST_HTTP_TIMEOUT_SECONDS", 10, 1, 120),
            HttpRetryCount = env.Int("LITTLENEST_HTTP_RETRY_COUNT", 2, 0, 5),
            EnableLegacyMvc = service == LittleNestService.Identity
                ? env.Bool("LITTLENEST_IDENTITY_LEGACY_MVC", true)
                : env.Bool("LITTLENEST_COMMERCE_LEGACY_MVC", false),
            UploadMaxBytes = env.Int("LITTLENEST_UPLOAD_MAX_BYTES", 5 * 1024 * 1024, 1024, 50 * 1024 * 1024),
            LoginMaxFailures = env.Int("LITTLENEST_LOGIN_MAX_FAILURES", 5, 3, 50),
            RegisterPerMinutePerIp = env.Int("LITTLENEST_REGISTER_PER_MINUTE", 60, 1, 10_000),
            TrustedProxies = trustedProxies
        };

        env.ThrowIfInvalid(serviceName);
        return settings;
    }
}

public sealed class JwtSettings
{
    public required string Issuer { get; init; }
    public required string Audience { get; init; }
    public required string Secret { get; init; }
    public required int LifetimeMinutes { get; init; }

    /// <summary>POST /auth/refresh never extends a session past this many hours after the original sign-in.</summary>
    public int MaxSessionHours { get; init; } = 24;
}
