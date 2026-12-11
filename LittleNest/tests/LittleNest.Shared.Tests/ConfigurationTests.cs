using LittleNest.Shared.Configuration;

namespace LittleNest.Shared.Tests;

public class DotEnvTests
{
    [Fact]
    public void Parse_handles_comments_quotes_export_inline_comments_and_semicolons()
    {
        var lines = new[]
        {
            "# full line comment",
            "",
            "PLAIN=value",
            "export EXPORTED=yes",
            "WITH_COMMENT=5101            # inline comment",
            "QUOTED=\"keep # this\"",
            "SINGLE='single quoted'",
            "CONN=Server=localhost,1433;Database=LittleNestDB;Password=a#b;TrustServerCertificate=True",
            "  SPACED  =  trimmed  ",
            "not a pair"
        };

        var parsed = DotEnv.Parse(lines).ToDictionary(p => p.Key, p => p.Value);

        Assert.Equal("value", parsed["PLAIN"]);
        Assert.Equal("yes", parsed["EXPORTED"]);
        Assert.Equal("5101", parsed["WITH_COMMENT"]);
        Assert.Equal("keep # this", parsed["QUOTED"]);
        Assert.Equal("single quoted", parsed["SINGLE"]);
        Assert.Equal("Server=localhost,1433;Database=LittleNestDB;Password=a#b;TrustServerCertificate=True", parsed["CONN"]);
        Assert.Equal("trimmed", parsed["SPACED"]);
        Assert.False(parsed.ContainsKey("not a pair"));
    }
}

public class SettingsTests
{
    [Fact]
    public void Placeholders_copied_from_env_example_are_refused()
    {
        var env = TestEnv.Valid();
        env["LITTLENEST_JWT_SECRET"] = "CHANGE_ME_generate_a_long_random_secret_value";
        env["LITTLENEST_DB_CONNECTION"] = "Server=localhost,1433;Database=LittleNestDB;User Id=sa;Password=CHANGE_ME_Strong_Passw0rd";

        var ex = Assert.Throws<ConfigurationValidationException>(() =>
            LittleNestSettings.Load(LittleNestService.Commerce, TestEnv.Getter(env)));

        Assert.Contains(ex.Errors, e => e.Contains("LITTLENEST_JWT_SECRET") && e.Contains("placeholder"));
        Assert.Contains(ex.Errors, e => e.Contains("LITTLENEST_DB_CONNECTION") && e.Contains("placeholder"));
    }

    [Fact]
    public void Trusted_proxies_are_opt_in_and_must_be_ip_addresses()
    {
        // Without it, X-Forwarded-For is ignored: a client cannot pick the IP used for rate limits and lockouts.
        Assert.Empty(LittleNestSettings.Load(LittleNestService.Identity, TestEnv.Getter(TestEnv.Valid())).TrustedProxies);

        var env = TestEnv.Valid();
        env["LITTLENEST_TRUSTED_PROXIES"] = "10.0.0.5, ::1";
        var proxies = LittleNestSettings.Load(LittleNestService.Identity, TestEnv.Getter(env)).TrustedProxies;
        Assert.Equal(new[] { System.Net.IPAddress.Parse("10.0.0.5"), System.Net.IPAddress.IPv6Loopback }, proxies);

        env["LITTLENEST_TRUSTED_PROXIES"] = "10.0.0.5, my-proxy";
        var ex = Assert.Throws<ConfigurationValidationException>(() =>
            LittleNestSettings.Load(LittleNestService.Identity, TestEnv.Getter(env)));
        Assert.Contains(ex.Errors, e => e.Contains("LITTLENEST_TRUSTED_PROXIES") && e.Contains("my-proxy"));
    }

    [Fact]
    public void Valid_environment_loads_with_defaults()
    {
        var s = LittleNestSettings.Load(LittleNestService.Commerce, TestEnv.Getter(TestEnv.Valid()));

        Assert.Equal(5102, s.Port);
        Assert.Equal("http://localhost:5102", s.ListenUrl);
        Assert.Equal("littlenest-commerce", s.ServiceName);
        Assert.Equal(new Uri("http://localhost:5101/"), s.IdentityBaseUrl);
        Assert.Equal(s.CommerceBaseUrl, s.CommercePublicUrl);
        Assert.Equal(new[] { "http://localhost:5173", "http://127.0.0.1:5173" }, s.CorsAllowedOrigins);
        Assert.Equal(60, s.Jwt.LifetimeMinutes);
        Assert.Equal(10, s.HttpTimeoutSeconds);
        Assert.Equal(2, s.HttpRetryCount);
        Assert.False(s.EnableLegacyMvc);   // Commerce legacy MVC defaults to off
        Assert.False(s.DbAutoMigrate);
    }

    [Fact]
    public void Identity_uses_its_own_port_and_legacy_mvc_default()
    {
        var s = LittleNestSettings.Load(LittleNestService.Identity, TestEnv.Getter(TestEnv.Valid()));
        Assert.Equal(5101, s.Port);
        Assert.True(s.EnableLegacyMvc);
        Assert.False(s.DbAutoMigrate); // only Commerce may migrate
    }

    [Fact]
    public void Every_missing_required_variable_is_reported_at_once()
    {
        var ex = Assert.Throws<ConfigurationValidationException>(() =>
            LittleNestSettings.Load(LittleNestService.Identity, _ => null));

        foreach (var name in new[] { "LITTLENEST_JWT_ISSUER", "LITTLENEST_JWT_AUDIENCE", "LITTLENEST_JWT_SECRET", "LITTLENEST_INTERNAL_API_KEY",
                     "LITTLENEST_DB_CONNECTION", "LITTLENEST_IDENTITY_BASE_URL", "LITTLENEST_COMMERCE_BASE_URL" })
        {
            Assert.Contains(ex.Errors, e => e.Contains(name));
        }
    }

    [Theory]
    [InlineData("LITTLENEST_JWT_SECRET", "too-short")]
    [InlineData("LITTLENEST_INTERNAL_API_KEY", "short")]
    [InlineData("LITTLENEST_CORS_ALLOWED_ORIGINS", "*")]
    [InlineData("LITTLENEST_CORS_ALLOWED_ORIGINS", "http://localhost:5173/app")]
    [InlineData("LITTLENEST_IDENTITY_BASE_URL", "not-a-url")]
    [InlineData("LITTLENEST_COMMERCE_PORT", "5101")]
    [InlineData("LITTLENEST_HTTP_TIMEOUT_SECONDS", "0")]
    [InlineData("LITTLENEST_LOG_FORMAT", "xml")]
    [InlineData("LITTLENEST_ENFORCE_HTTPS", "maybe")]
    public void Invalid_values_are_rejected(string key, string value)
    {
        var env = TestEnv.Valid();
        env[key] = value;

        var ex = Assert.Throws<ConfigurationValidationException>(() =>
            LittleNestSettings.Load(LittleNestService.Commerce, TestEnv.Getter(env)));
        Assert.NotEmpty(ex.Errors);
    }
}
