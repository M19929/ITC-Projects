using System.Security.Claims;
using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.DAL.Enums;
using LittleNest.Shared.Auth;
using LittleNest.Shared.Errors;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using LittleNest.Shared.Hosting;

namespace LittleNest.Identity.Web.Api;

/// <summary>Registration, login and token refresh. Tokens are accepted by both services.</summary>
[Route("api/v1/auth")]
public sealed class AuthApiController : IdentityApiControllerBase
{
    private readonly IAuthService _auth;
    private readonly IUserProfileService _profiles;
    private readonly ISellerService _sellers;
    private readonly JwtTokenIssuer _tokens;
    private readonly LoginThrottle _throttle;
    private readonly ILogger<AuthApiController> _logger;

    public AuthApiController(IAuthService auth, IUserProfileService profiles, ISellerService sellers, JwtTokenIssuer tokens, LoginThrottle throttle, ILogger<AuthApiController> logger)
    {
        _throttle = throttle;
        _auth = auth;
        _profiles = profiles;
        _sellers = sellers;
        _tokens = tokens;
        _logger = logger;
    }

    /// <summary>Creates a Customer account and returns an access token. 201 / 400 / 409.</summary>
    [AllowAnonymous]
    [EnableRateLimiting(LittleNestHosting.RegisterRateLimitPolicy)]
    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request, CancellationToken ct)
    {
        var result = await _auth.RegisterAsync(new RegisterUserDto
        {
            FullName = request.FullName,
            Email = request.Email,
            Phone = request.Phone,
            Password = request.Password
        }, ct);
        if (!result.Succeeded)
        {
            return Failure(result);
        }

        _logger.LogInformation("Registered user {UserId}", result.Data!.UserID);
        var response = await IssueAsync(result.Data!.UserID, ct);
        return CreatedAtAction(nameof(Me), null, response);
    }

    /// <summary>Exchanges email + password for an access token. 200 / 400 / 401.</summary>
    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request, CancellationToken ct)
    {
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
        // Reserve the attempt before the (slow) password check, so parallel guesses cannot pass the limit.
        if (!_throttle.TryBeginAttempt(request.Email, ip, out var retryAfter))
        {
            _logger.LogWarning("Login refused: too many failed attempts for this account or address");
            Response.Headers.RetryAfter = ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();
            return ProblemResult(429, "Too many failed sign-in attempts. Please wait 15 minutes and try again.", ApiErrorCodes.TooManyRequests);
        }

        ServiceResult<AuthenticatedUserDto> result;
        try
        {
            result = await _auth.LoginAsync(new LoginDto { Email = request.Email, Password = request.Password }, ct);
        }
        catch
        {
            _throttle.Release(request.Email, ip);
            throw;
        }

        if (!result.Succeeded)
        {
            _throttle.RecordFailure(request.Email, ip);
            _logger.LogWarning("Failed login attempt");
            return UnauthorizedProblem("Invalid email or password.", ApiErrorCodes.InvalidCredentials);
        }

        _throttle.Reset(request.Email, ip);
        return Ok(await IssueAsync(result.Data!.UserID, ct));
    }

    /// <summary>
    /// Re-issues a token with the user's current role and seller status
    /// (call after a seller application is approved). The new token never lasts past
    /// LITTLENEST_JWT_MAX_SESSION_HOURS after the original sign-in, and tokens issued before a password change
    /// (or for a removed account) are not renewed. 200 / 401.
    /// </summary>
    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh(CancellationToken ct)
    {
        var sessionStart = JwtTokenIssuer.ReadSessionStart(User);
        if (sessionStart == null || !_tokens.CanRenew(sessionStart.Value))
        {
            return UnauthorizedProblem("Your session has ended. Please sign in again.", ApiErrorCodes.SessionExpired);
        }

        var passwordHash = await _profiles.GetPasswordHashAsync(CurrentUserId, ct);
        if (passwordHash == null)
        {
            return UnauthorizedProblem("This account no longer exists.", ApiErrorCodes.SessionExpired);
        }

        if (!_tokens.StampMatches(User.FindFirstValue(LittleNestClaims.SecurityStamp), passwordHash))
        {
            return UnauthorizedProblem("Your password was changed. Please sign in again.", ApiErrorCodes.SessionExpired);
        }

        var response = await TryIssueAsync(CurrentUserId, ct, sessionStart);
        return response == null
            ? UnauthorizedProblem("This account no longer exists.", ApiErrorCodes.SessionExpired)
            : Ok(response);
    }

    /// <summary>The authenticated user's account, including seller status. 200 / 401.</summary>
    [HttpGet("me")]
    public async Task<ActionResult<UserResponse>> Me(CancellationToken ct)
    {
        var user = await LoadUserAsync(CurrentUserId, ct);
        return user == null ? NotFoundProblem("Account not found.") : Ok(user);
    }

    private async Task<AuthResponse> IssueAsync(int userId, CancellationToken ct) =>
        await TryIssueAsync(userId, ct)
        ?? throw new InvalidOperationException($"User {userId} disappeared while issuing a token.");

    /// <summary>Null when the user no longer exists. <paramref name="sessionStart"/> is set when renewing.</summary>
    private async Task<AuthResponse?> TryIssueAsync(int userId, CancellationToken ct, DateTime? sessionStart = null)
    {
        var user = await LoadUserAsync(userId, ct);
        var passwordHash = await _profiles.GetPasswordHashAsync(userId, ct);
        if (user == null || passwordHash == null)
        {
            return null;
        }

        var (token, expires) = _tokens.Issue(
            user.UserId, user.Email, user.FullName, user.Role.ToString(),
            user.Seller?.SellerId, user.Seller?.ApprovalStatus.ToString(),
            _tokens.SecurityStamp(passwordHash), sessionStart);
        return new AuthResponse(token, "Bearer", expires, (int)Math.Round((expires - DateTime.UtcNow).TotalSeconds), user);
    }

    internal static async Task<UserResponse?> LoadUserAsync(IUserProfileService profiles, ISellerService sellers, int userId, CancellationToken ct)
    {
        var profile = await profiles.GetAsync(userId, ct);
        if (profile == null)
        {
            return null;
        }

        var seller = await sellers.GetForUserAsync(userId, ct);
        return new UserResponse(
            profile.UserID, profile.FullName, profile.Email, profile.Phone, profile.Role, profile.CreatedAt,
            seller == null ? null : new SellerSummary(seller.SellerID, seller.StoreName, seller.ApprovalStatus));
    }

    private Task<UserResponse?> LoadUserAsync(int userId, CancellationToken ct) => LoadUserAsync(_profiles, _sellers, userId, ct);
}
