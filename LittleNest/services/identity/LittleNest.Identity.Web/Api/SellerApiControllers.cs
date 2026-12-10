using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.DAL.Enums;
using LittleNest.Shared.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Api;

/// <summary>Seller onboarding for the signed-in user.</summary>
[Route("api/v1/seller")]
public sealed class SellerApiController : IdentityApiControllerBase
{
    private readonly ISellerService _sellers;

    public SellerApiController(ISellerService sellers)
    {
        _sellers = sellers;
    }

    /// <summary>The user's seller application/store. 404 if the user never applied.</summary>
    [HttpGet]
    public async Task<ActionResult<SellerResponse>> Get(CancellationToken ct)
    {
        var seller = await _sellers.GetForUserAsync(CurrentUserId, ct);
        return seller == null ? NotFoundProblem("You have not applied to become a seller.") : Ok(SellerResponse.From(seller));
    }

    /// <summary>Submit (201) or resubmit (200) a seller application. Status becomes Pending. 400 / 409.</summary>
    [HttpPost("application")]
    public async Task<ActionResult<SellerResponse>> Apply(SellerApplicationRequest request, CancellationToken ct)
    {
        var existed = await _sellers.GetForUserAsync(CurrentUserId, ct) != null;
        var result = await _sellers.ApplyAsync(CurrentUserId, request.ToDto(), ct);
        if (!result.Succeeded)
        {
            return Failure(result);
        }

        var seller = SellerResponse.From((await _sellers.GetForUserAsync(CurrentUserId, ct))!);
        return existed ? Ok(seller) : CreatedAtAction(nameof(Get), null, seller);
    }

    /// <summary>Approved sellers update their store profile. 200 / 400 / 403.</summary>
    [Authorize(Policy = "ApprovedSeller", AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPut("store")]
    public async Task<ActionResult<SellerResponse>> UpdateStore(SellerApplicationRequest request, CancellationToken ct)
    {
        var result = await _sellers.UpdateStoreAsync(CurrentUserId, request.ToDto(), ct);
        if (!result.Succeeded)
        {
            return Failure(result);
        }

        return Ok(SellerResponse.From((await _sellers.GetForUserAsync(CurrentUserId, ct))!));
    }
}

/// <summary>Admin review of seller applications.</summary>
[Route("api/v1/admin/sellers")]
[Authorize(Roles = Roles.Admin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
public sealed class AdminSellersApiController : IdentityApiControllerBase
{
    private readonly ISellerService _sellers;

    public AdminSellersApiController(ISellerService sellers)
    {
        _sellers = sellers;
    }

    /// <summary>All applications, pending first. Optional ?status=Pending|Approved|Rejected.</summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<SellerApplicationResponse>>> List([FromQuery] ApprovalStatus? status, CancellationToken ct)
    {
        var items = await _sellers.ListAsync(ct);
        return Ok(items
            .Where(s => status == null || s.ApprovalStatus == status)
            .Select(SellerApplicationResponse.From)
            .ToList());
    }

    [HttpPost("{sellerId:int}/approve")]
    public Task<ActionResult<SellerApplicationResponse>> Approve(int sellerId, CancellationToken ct) =>
        DecideAsync(sellerId, approve: true, ct);

    [HttpPost("{sellerId:int}/reject")]
    public Task<ActionResult<SellerApplicationResponse>> Reject(int sellerId, CancellationToken ct) =>
        DecideAsync(sellerId, approve: false, ct);

    private async Task<ActionResult<SellerApplicationResponse>> DecideAsync(int sellerId, bool approve, CancellationToken ct)
    {
        var result = approve ? await _sellers.ApproveAsync(sellerId, ct) : await _sellers.RejectAsync(sellerId, ct);
        if (!result.Succeeded)
        {
            return Failure(result);
        }

        var item = (await _sellers.ListAsync(ct)).First(s => s.SellerID == sellerId);
        return Ok(SellerApplicationResponse.From(item));
    }
}
