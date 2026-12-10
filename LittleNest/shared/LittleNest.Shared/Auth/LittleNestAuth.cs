using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using LittleNest.Shared.Configuration;
using Microsoft.AspNetCore.Authentication;
using LittleNest.Shared.Errors;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace LittleNest.Shared.Auth;

/// <summary>Role names shared by both services (values stored in Users.Role).</summary>
public static class Roles
{
    public const string Customer = "Customer";
    public const string Seller = "Seller";
    public const string Admin = "Admin";
    public const string SellerOrAdmin = Seller + "," + Admin;
}

/// <summary>Custom JWT claim names (standard ones: sub, email, name, role).</summary>
public static class LittleNestClaims
{
    public const string SellerId = "seller_id";
    public const string SellerStatus = "seller_status";
}

public static class Policies
{
    /// <summary>Role Seller and seller_status=Approved in the token. Commerce re-checks live with Identity on writes.</summary>
    public const string ApprovedSellerToken = "ApprovedSellerToken";
}

public static class ClaimsPrincipalExtensions
{
    /// <summary>The authenticated user's id (sub). Only call on [Authorize] endpoints.</summary>
    public static int GetUserId(this ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return int.TryParse(raw, out var id)
            ? id
            : throw new InvalidOperationException("Authenticated principal has no numeric user id claim.");
    }

    public static int? GetSellerId(this ClaimsPrincipal user) =>
        int.TryParse(user.FindFirstValue(LittleNestClaims.SellerId), out var id) ? id : null;

    public static bool IsAdmin(this ClaimsPrincipal user) => user.IsInRole(Roles.Admin);
}

/// <summary>Issues access tokens (used by the Identity service only).</summary>
public sealed class JwtTokenIssuer
{
    private readonly JwtSettings _settings;
    private readonly SigningCredentials _credentials;

    public JwtTokenIssuer(LittleNestSettings settings)
    {
        _settings = settings.Jwt;
        _credentials = new SigningCredentials(LittleNestAuth.CreateSigningKey(_settings), SecurityAlgorithms.HmacSha256);
    }

    public (string Token, DateTime ExpiresAtUtc) Issue(int userId, string email, string fullName, string role, int? sellerId, string? sellerStatus)
    {
        var now = DateTime.UtcNow;
        var expires = now.AddMinutes(_settings.LifetimeMinutes);
        var claims = new Dictionary<string, object>
        {
            [JwtRegisteredClaimNames.Sub] = userId.ToString(),
            [JwtRegisteredClaimNames.Email] = email,
            [JwtRegisteredClaimNames.Name] = fullName,
            ["role"] = role,
            [JwtRegisteredClaimNames.Jti] = Guid.NewGuid().ToString("N")
        };
        if (sellerId.HasValue)
        {
            claims[LittleNestClaims.SellerId] = sellerId.Value.ToString();
        }

        if (sellerStatus != null)
        {
            claims[LittleNestClaims.SellerStatus] = sellerStatus;
        }

        var token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = _settings.Issuer,
            Audience = _settings.Audience,
            IssuedAt = now,
            NotBefore = now,
            Expires = expires,
            Claims = claims,
            SigningCredentials = _credentials
        });

        return (token, expires);
    }
}

public static class LittleNestAuth
{
    public const string ApiScheme = JwtBearerDefaults.AuthenticationScheme;

    public static SymmetricSecurityKey CreateSigningKey(JwtSettings settings) =>
        new(Encoding.UTF8.GetBytes(settings.Secret));

    /// <summary>
    /// Registers JWT bearer validation with the shared issuer/audience/secret so tokens issued by
    /// Identity are accepted by Commerce (and vice versa) without any network call.
    /// </summary>
    public static AuthenticationBuilder AddLittleNestJwt(this AuthenticationBuilder builder, LittleNestSettings settings)
    {
        return builder.AddJwtBearer(ApiScheme, options =>
        {
            options.RequireHttpsMetadata = settings.EnforceHttps;
            options.MapInboundClaims = true; // sub -> NameIdentifier, role -> ClaimTypes.Role
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = settings.Jwt.Issuer,
                ValidateAudience = true,
                ValidAudience = settings.Jwt.Audience,
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = CreateSigningKey(settings.Jwt),
                ValidAlgorithms = new[] { SecurityAlgorithms.HmacSha256 },
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromSeconds(30),
                NameClaimType = ClaimTypes.Name,
                RoleClaimType = ClaimTypes.Role
            };
            options.Events = new JwtBearerEvents
            {
                OnAuthenticationFailed = ctx =>
                {
                    ctx.HttpContext.RequestServices.GetRequiredService<ILoggerFactory>()
                        .CreateLogger("LittleNest.Auth")
                        .LogWarning("JWT rejected: {Reason}", ctx.Exception.GetType().Name);
                    if (ctx.Exception is SecurityTokenExpiredException)
                    {
                        ctx.HttpContext.Items["auth_error_detail"] = "The access token has expired. Log in again.";
                    }

                    return Task.CompletedTask;
                },
                OnChallenge = async ctx =>
                {
                    // Write the same problem+json shape as every other error instead of an empty 401.
                    ctx.HandleResponse();
                    ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    ctx.Response.Headers.WWWAuthenticate = "Bearer";
                    var detail = ctx.HttpContext.Items["auth_error_detail"] as string
                                 ?? (ctx.AuthenticateFailure != null
                                     ? "The access token is invalid."
                                     : "Authentication is required. Send 'Authorization: Bearer <accessToken>'.");
                    await WriteProblemAsync(ctx.HttpContext, 401, "Unauthorized", detail, ApiErrorCodes.Unauthorized);
                },
                OnForbidden = async ctx =>
                {
                    ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                    await WriteProblemAsync(ctx.HttpContext, 403, "Forbidden",
                        "You do not have permission to perform this action.", ApiErrorCodes.Forbidden);
                }
            };
        });
    }

    public static void AddLittleNestPolicies(this Microsoft.AspNetCore.Authorization.AuthorizationOptions options)
    {
        options.AddPolicy(Policies.ApprovedSellerToken, policy => policy
            .AddAuthenticationSchemes(ApiScheme)
            .RequireAuthenticatedUser()
            .RequireRole(Roles.Seller)
            .RequireClaim(LittleNestClaims.SellerStatus, "Approved"));
    }

    internal static async Task WriteProblemAsync(HttpContext context, int status, string title, string detail, string code)
    {
        var problem = new ProblemDetails { Status = status, Title = title, Detail = detail };
        problem.Extensions["code"] = code;
        await context.RequestServices.GetRequiredService<IProblemDetailsService>()
            .WriteAsync(new ProblemDetailsContext { HttpContext = context, ProblemDetails = problem });
    }
}

/// <summary>
/// Shared secret for service-to-service endpoints (/internal/*). Compared in constant time.
/// A rejected key is flagged with a response header so the calling service can log a configuration mismatch.
/// </summary>
public static class InternalApiKey
{
    public const string HeaderName = "X-Internal-Api-Key";
    public const string RejectedHeader = "X-Internal-Key-Rejected";

    public static bool Matches(string? provided, string expected)
    {
        if (string.IsNullOrEmpty(provided))
        {
            return false;
        }

        var a = SHA256.HashData(Encoding.UTF8.GetBytes(provided));
        var b = SHA256.HashData(Encoding.UTF8.GetBytes(expected));
        return CryptographicOperations.FixedTimeEquals(a, b);
    }
}

/// <summary>Requires a valid X-Internal-Api-Key. Combine with [Authorize] when the caller must also forward a user JWT.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class InternalApiAttribute : Attribute, IAsyncAuthorizationFilter, IOrderedFilter
{
    // Run before [Authorize] so a missing key is reported as such, not as a missing JWT.
    public int Order => -1000;

    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        var settings = context.HttpContext.RequestServices.GetRequiredService<LittleNestSettings>();
        var provided = context.HttpContext.Request.Headers[InternalApiKey.HeaderName].ToString();
        if (InternalApiKey.Matches(provided, settings.InternalApiKey))
        {
            return;
        }

        context.HttpContext.RequestServices.GetRequiredService<ILoggerFactory>()
            .CreateLogger("LittleNest.InternalApi")
            .LogWarning("Rejected internal call to {Path}: {Reason}", context.HttpContext.Request.Path.Value,
                string.IsNullOrEmpty(provided) ? "missing key" : "wrong key");

        context.HttpContext.Response.Headers[InternalApiKey.RejectedHeader] = "true";
        context.HttpContext.Response.StatusCode = StatusCodes.Status401Unauthorized;
        await LittleNestAuth.WriteProblemAsync(context.HttpContext, 401, "Unauthorized",
            "A valid X-Internal-Api-Key header is required for internal endpoints.", ApiErrorCodes.InvalidInternalKey);
        context.Result = new EmptyResult();
    }
}
