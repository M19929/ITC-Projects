using System.Security.Claims;
using LittleNest.Shared.Auth;
using LittleNest.Shared.Configuration;
using LittleNest.Shared.Hosting;
using LittleNest.Shared.ServiceClients;

namespace LittleNest.Commerce.Web.Integration;

/// <summary>The only place where Commerce talks to the Identity service.</summary>
public interface IIdentityClient
{
    /// <summary>Live role + seller approval for a user (internal key only).</summary>
    Task<ServiceResponse<IdentitySeller>> GetSellerAsync(int userId, CancellationToken ct);

    /// <summary>An address owned by the user; the current request's JWT is forwarded and must belong to that user.</summary>
    Task<ServiceResponse<IdentityAddress>> GetUserAddressAsync(int userId, int addressId, CancellationToken ct);
}

public sealed record IdentitySeller(int UserId, string Role, int? SellerId, string? ApprovalStatus, bool IsApprovedSeller);

public sealed record IdentityAddress(
    int AddressId,
    int UserId,
    string City,
    string Street,
    string BuildingNumber,
    string? ApartmentNumber,
    string? PostalCode);

public sealed class IdentityClient : ServiceClientBase, IIdentityClient
{
    public IdentityClient(HttpClient http, LittleNestSettings settings, IHttpContextAccessor accessor, ILogger<IdentityClient> logger)
        : base(http, settings.ClientOptions("identity", settings.IdentityBaseUrl), accessor, logger)
    {
    }

    public Task<ServiceResponse<IdentitySeller>> GetSellerAsync(int userId, CancellationToken ct) =>
        GetAsync<IdentitySeller>($"internal/v1/users/{userId}/seller", forwardUserToken: false, ct);

    public Task<ServiceResponse<IdentityAddress>> GetUserAddressAsync(int userId, int addressId, CancellationToken ct) =>
        GetAsync<IdentityAddress>($"internal/v1/users/{userId}/addresses/{addressId}", forwardUserToken: true, ct);
}

/// <summary>Outcome of the live seller check.</summary>
public sealed record SellerAccess(bool Allowed, bool IsAdmin, int? SellerId, string? DenialReason)
{
    public bool CanManage(int productSellerId) => Allowed && (IsAdmin || SellerId == productSellerId);
}

/// <summary>
/// Authorizes seller operations. The JWT's role/seller claims can be stale (an admin may have rejected the
/// seller after the token was issued), so for sellers the decision comes from Identity on every request
/// (cached for the rest of that request). Admins are allowed without a lookup.
/// </summary>
public sealed class SellerAccessResolver
{
    private readonly IIdentityClient _identity;
    private SellerAccess? _cached;

    public SellerAccessResolver(IIdentityClient identity)
    {
        _identity = identity;
    }

    public async Task<SellerAccess> ResolveAsync(ClaimsPrincipal user, CancellationToken ct)
    {
        if (_cached != null)
        {
            return _cached;
        }

        if (user.IsAdmin())
        {
            return _cached = new SellerAccess(true, true, null, null);
        }

        var response = await _identity.GetSellerAsync(user.GetUserId(), ct);
        if (response.IsNotFound || response.Value == null)
        {
            return _cached = new SellerAccess(false, false, null, "Your account was not found.");
        }

        var seller = response.Value;
        _cached = seller.IsApprovedSeller && seller.SellerId.HasValue
            ? new SellerAccess(true, false, seller.SellerId, null)
            : new SellerAccess(false, false, seller.SellerId,
                seller.SellerId == null
                    ? "You need an approved seller account to do this."
                    : $"Your seller account is {seller.ApprovalStatus ?? "Pending"}, not Approved.");
        return _cached;
    }
}
