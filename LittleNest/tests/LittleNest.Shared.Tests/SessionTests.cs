using System.Security.Claims;
using LittleNest.Shared.Auth;
using LittleNest.Shared.Configuration;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace LittleNest.Shared.Tests;

/// <summary>
/// POST /auth/refresh used to re-issue a fresh token for any valid token, so a session could be renewed forever
/// and survived a password change. Tokens now carry the session start and a password-derived stamp.
/// </summary>
public sealed class SessionTests
{
    private sealed class ManualClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 1, 1, 8, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private static LittleNestSettings Settings(string? maxSessionHours = null)
    {
        var env = TestEnv.Valid();
        if (maxSessionHours != null)
        {
            env["LITTLENEST_JWT_MAX_SESSION_HOURS"] = maxSessionHours;
        }

        return LittleNestSettings.Load(LittleNestService.Identity, TestEnv.Getter(env));
    }

    [Fact]
    public void Max_session_length_defaults_to_24_hours_and_is_validated()
    {
        Assert.Equal(24, Settings().Jwt.MaxSessionHours);
        Assert.Equal(2, Settings("2").Jwt.MaxSessionHours);
        Assert.Throws<ConfigurationValidationException>(() => Settings("0"));
        Assert.Throws<ConfigurationValidationException>(() => Settings("721"));
    }

    [Fact]
    public async Task Renewed_tokens_never_outlive_the_original_sign_in()
    {
        var clock = new ManualClock();
        var settings = Settings("2");
        var issuer = new JwtTokenIssuer(settings, clock);
        var signedInAt = clock.Now.UtcDateTime;

        // 90 minutes later the 60-minute token is renewed: it may only last until the 2-hour mark.
        clock.Now = clock.Now.AddMinutes(90);
        Assert.True(issuer.CanRenew(signedInAt));
        var (token, expires) = issuer.Issue(42, "a@b.c", "Ann", Roles.Customer, null, null, "stamp", signedInAt);
        Assert.Equal(signedInAt.AddHours(2), expires);

        var result = await new JsonWebTokenHandler().ValidateTokenAsync(token, new TokenValidationParameters
        {
            ValidIssuer = settings.Jwt.Issuer,
            ValidAudience = settings.Jwt.Audience,
            IssuerSigningKey = LittleNestAuth.CreateSigningKey(settings.Jwt),
            ValidateLifetime = false
        });
        Assert.True(result.IsValid, result.Exception?.Message);
        var principal = new ClaimsPrincipal(result.ClaimsIdentity);
        Assert.Equal(signedInAt, JwtTokenIssuer.ReadSessionStart(principal));
        Assert.Equal("stamp", principal.FindFirstValue(LittleNestClaims.SecurityStamp));

        // At the 2-hour mark the session cannot be renewed any more.
        clock.Now = clock.Now.AddMinutes(30);
        Assert.False(issuer.CanRenew(signedInAt));
    }

    [Fact]
    public void A_new_sign_in_starts_a_new_session()
    {
        var clock = new ManualClock();
        var issuer = new JwtTokenIssuer(Settings(), clock);
        var (_, expires) = issuer.Issue(1, "a@b.c", "Ann", Roles.Customer, null, null);
        Assert.Equal(clock.Now.UtcDateTime.AddMinutes(60), expires);
    }

    [Fact]
    public void The_security_stamp_changes_with_the_password_hash()
    {
        var issuer = new JwtTokenIssuer(Settings());
        var before = issuer.SecurityStamp("AQAAAAIAAYagAAAAEold");
        Assert.Equal(before, issuer.SecurityStamp("AQAAAAIAAYagAAAAEold"));
        Assert.NotEqual(before, issuer.SecurityStamp("AQAAAAIAAYagAAAAEnew"));
        Assert.True(issuer.StampMatches(before, "AQAAAAIAAYagAAAAEold"));
        Assert.False(issuer.StampMatches(before, "AQAAAAIAAYagAAAAEnew"));
        Assert.False(issuer.StampMatches(null, "AQAAAAIAAYagAAAAEold"));
        Assert.DoesNotContain("AQAAAAIAAYag", before); // the hash itself never goes into the token
    }

    [Fact]
    public void Tokens_without_a_session_start_are_not_renewable()
    {
        var principal = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, "1") }, "test"));
        Assert.Null(JwtTokenIssuer.ReadSessionStart(principal));
    }
}
