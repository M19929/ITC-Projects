using System.Security.Claims;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Enums;
using LittleNest.Shared.Auth;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Identity.Web.Authorization;

public static class AppClaimTypes
{
    public const string SellerApproved = "SellerApproved";
    public const string Refreshed = "ln-refreshed";
}

public static class AuthClaims
{
    public static ClaimsPrincipal CreatePrincipal(AuthenticatedUserDto user)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.UserID.ToString()),
            new(ClaimTypes.Email, user.Email),
            new(ClaimTypes.Name, user.FullName),
            new(ClaimTypes.Role, user.Role.ToString())
        };

        var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
        return new ClaimsPrincipal(identity);
    }
}

public class DbRoleClaimsTransformation : IClaimsTransformation
{
    private readonly AppDbContext _db;

    public DbRoleClaimsTransformation(AppDbContext db)
    {
        _db = db;
    }

    public async Task<ClaimsPrincipal> TransformAsync(ClaimsPrincipal principal)
    {
        if (principal.Identity?.IsAuthenticated != true || principal.HasClaim(c => c.Type == AppClaimTypes.Refreshed))
        {
            return principal;
        }

        var idValue = principal.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(idValue, out var userId))
        {
            return principal;
        }

        var user = await _db.Users.AsNoTracking()
            .Where(u => u.UserID == userId)
            .Select(u => new
            {
                u.UserID,
                u.Email,
                u.FullName,
                u.Role,
                Approval = u.Seller != null ? (ApprovalStatus?)u.Seller.ApprovalStatus : null
            })
            .FirstOrDefaultAsync();

        if (user == null)
        {
            return principal;
        }

        var identity = new ClaimsIdentity(
            CookieAuthenticationDefaults.AuthenticationScheme,
            ClaimTypes.Name,
            ClaimTypes.Role);
        identity.AddClaim(new Claim(ClaimTypes.NameIdentifier, user.UserID.ToString()));
        identity.AddClaim(new Claim(ClaimTypes.Email, user.Email));
        identity.AddClaim(new Claim(ClaimTypes.Name, user.FullName));
        identity.AddClaim(new Claim(ClaimTypes.Role, user.Role.ToString()));
        identity.AddClaim(new Claim(AppClaimTypes.Refreshed, "1"));
        if (user.Role == UserRole.Seller && user.Approval == ApprovalStatus.Approved)
        {
            identity.AddClaim(new Claim(AppClaimTypes.SellerApproved, "true"));
        }

        // Keep the JWT session claims: POST /auth/refresh needs them to cap the session and detect password changes.
        foreach (var claim in principal.FindAll(c => c.Type is LittleNestClaims.SessionStart or LittleNestClaims.SecurityStamp))
        {
            identity.AddClaim(new Claim(claim.Type, claim.Value));
        }

        return new ClaimsPrincipal(identity);
    }
}
