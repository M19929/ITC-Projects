using System.Security.Claims;
using LittleNest.Shared.Auth;
using LittleNest.Shared.Configuration;
using LittleNest.Shared.Errors;
using LittleNest.Shared.Http;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace LittleNest.Shared.Tests;

public class SecurityTests
{
    [Fact]
    public void Internal_key_comparison_is_exact()
    {
        var key = new string('k', 64);
        Assert.True(InternalApiKey.Matches(key, key));
        Assert.False(InternalApiKey.Matches(key + "x", key));
        Assert.False(InternalApiKey.Matches(null, key));
        Assert.False(InternalApiKey.Matches("", key));
        Assert.False(InternalApiKey.Matches(key.ToUpperInvariant(), key));
    }

    [Theory]
    [InlineData("abc-123_X.y", "abc-123_X.y")]
    [InlineData("has space", null)]
    [InlineData("inject\r\nheader", null)]
    [InlineData("", null)]
    public void Correlation_ids_are_sanitized(string input, string? expected) =>
        Assert.Equal(expected, CorrelationId.Sanitize(input));

    [Fact]
    public void Correlation_ids_longer_than_64_chars_are_rejected() =>
        Assert.Null(CorrelationId.Sanitize(new string('a', 65)));

    [Fact]
    public async Task Issued_jwt_validates_with_shared_settings_and_carries_claims()
    {
        var settings = LittleNestSettings.Load(LittleNestService.Identity, TestEnv.Getter(TestEnv.Valid()));
        var (token, expires) = new JwtTokenIssuer(settings).Issue(42, "a@b.c", "Ann", Roles.Seller, 7, "Approved");

        var result = await new JsonWebTokenHandler().ValidateTokenAsync(token, new TokenValidationParameters
        {
            ValidIssuer = settings.Jwt.Issuer,
            ValidAudience = settings.Jwt.Audience,
            IssuerSigningKey = LittleNestAuth.CreateSigningKey(settings.Jwt),
            ValidAlgorithms = new[] { SecurityAlgorithms.HmacSha256 }
        });

        Assert.True(result.IsValid, result.Exception?.Message);
        Assert.Equal("42", result.Claims[JwtRegisteredClaimNames.Sub]);
        Assert.Equal("Seller", result.Claims["role"]);
        Assert.Equal("7", result.Claims[LittleNestClaims.SellerId].ToString());
        Assert.InRange(expires, DateTime.UtcNow.AddMinutes(59), DateTime.UtcNow.AddMinutes(61));
    }

    [Fact]
    public async Task Jwt_signed_with_another_secret_is_rejected()
    {
        var settings = LittleNestSettings.Load(LittleNestService.Identity, TestEnv.Getter(TestEnv.Valid()));
        var other = TestEnv.Valid();
        other["LITTLENEST_JWT_SECRET"] = new string('x', 48);
        var forged = new JwtTokenIssuer(LittleNestSettings.Load(LittleNestService.Identity, TestEnv.Getter(other)))
            .Issue(1, "x@y.z", "X", Roles.Admin, null, null).Token;

        var result = await new JsonWebTokenHandler().ValidateTokenAsync(forged, new TokenValidationParameters
        {
            ValidIssuer = settings.Jwt.Issuer,
            ValidAudience = settings.Jwt.Audience,
            IssuerSigningKey = LittleNestAuth.CreateSigningKey(settings.Jwt)
        });

        Assert.False(result.IsValid);
    }

    [Fact]
    public void Claims_helpers_read_user_and_seller_ids()
    {
        var user = new ClaimsPrincipal(new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, "15"),
            new Claim(LittleNestClaims.SellerId, "3"),
            new Claim(ClaimTypes.Role, Roles.Admin)
        }, "test"));

        Assert.Equal(15, user.GetUserId());
        Assert.Equal(3, user.GetSellerId());
        Assert.True(user.IsAdmin());
    }

    [Theory]
    [InlineData(400, "bad_request")]
    [InlineData(401, "unauthorized")]
    [InlineData(403, "forbidden")]
    [InlineData(404, "not_found")]
    [InlineData(409, "conflict")]
    [InlineData(500, "internal_error")]
    [InlineData(503, "upstream_unavailable")]
    public void Status_codes_map_to_stable_error_codes(int status, string code) =>
        Assert.Equal(code, ApiErrorCodes.ForStatus(status));
}
