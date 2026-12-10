using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Enums;
using LittleNest.Shared.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Identity.Web.Api;

/// <summary>
/// Service-to-service endpoints used by Commerce. Every call needs X-Internal-Api-Key;
/// user-scoped lookups additionally need the end user's forwarded JWT.
/// Not intended for browsers (no CORS use, not documented for the frontend).
/// </summary>
[Route("internal/v1/users/{userId:int}")]
[InternalApi]
public sealed class InternalApiController : IdentityApiControllerBase
{
    private readonly IAddressService _addresses;
    private readonly AppDbContext _db;

    public InternalApiController(IAddressService addresses, AppDbContext db)
    {
        _addresses = addresses;
        _db = db;
    }

    /// <summary>
    /// An address owned by the user. The forwarded JWT must belong to the same user (or an admin),
    /// so a compromised internal key alone cannot read other people's addresses. 200 / 401 / 403 / 404.
    /// </summary>
    [HttpGet("addresses/{addressId:int}")]
    public async Task<ActionResult<InternalAddressResponse>> GetAddress(int userId, int addressId, CancellationToken ct)
    {
        if (CurrentUserId != userId && !User.IsAdmin())
        {
            return ForbiddenProblem("The forwarded token does not belong to this user.");
        }

        var address = await _addresses.GetAsync(userId, addressId, ct);
        return address == null
            ? NotFoundProblem("Address not found for this user.")
            : Ok(new InternalAddressResponse(address.AddressID, userId, address.City, address.Street,
                address.BuildingNumber, address.ApartmentNumber, address.PostalCode));
    }

    /// <summary>Live seller status (role + approval) used by Commerce before seller writes. 200 / 401 / 404.</summary>
    [AllowAnonymous] // internal key only: Commerce may check sellers outside a user request
    [HttpGet("seller")]
    public async Task<ActionResult<InternalSellerResponse>> GetSeller(int userId, CancellationToken ct)
    {
        var user = await _db.Users.AsNoTracking()
            .Where(u => u.UserID == userId)
            .Select(u => new
            {
                u.Role,
                SellerId = u.Seller != null ? (int?)u.Seller.SellerID : null,
                Approval = u.Seller != null ? u.Seller.ApprovalStatus : null
            })
            .FirstOrDefaultAsync(ct);

        if (user == null)
        {
            return NotFoundProblem("User not found.");
        }

        var approved = user.Role == UserRole.Seller && user.Approval == ApprovalStatus.Approved;
        return Ok(new InternalSellerResponse(userId, user.Role, user.SellerId, user.Approval, approved));
    }
}
