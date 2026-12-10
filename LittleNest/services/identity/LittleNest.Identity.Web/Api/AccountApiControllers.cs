using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.BLL.Services;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Api;

/// <summary>The signed-in user's profile.</summary>
[Route("api/v1/profile")]
public sealed class ProfileApiController : IdentityApiControllerBase
{
    private readonly IUserProfileService _profiles;
    private readonly ISellerService _sellers;

    public ProfileApiController(IUserProfileService profiles, ISellerService sellers)
    {
        _profiles = profiles;
        _sellers = sellers;
    }

    [HttpGet]
    public async Task<ActionResult<UserResponse>> Get(CancellationToken ct)
    {
        var user = await AuthApiController.LoadUserAsync(_profiles, _sellers, CurrentUserId, ct);
        return user == null ? NotFoundProblem("Account not found.") : Ok(user);
    }

    /// <summary>200 / 400 / 409 (email already used).</summary>
    [HttpPut]
    public async Task<ActionResult<UserResponse>> Update(UpdateProfileRequest request, CancellationToken ct)
    {
        var result = await _profiles.UpdateAsync(CurrentUserId,
            new UpdateUserProfileDto { FullName = request.FullName, Email = request.Email, Phone = request.Phone }, ct);
        if (!result.Succeeded)
        {
            return Failure(result);
        }

        return Ok(await AuthApiController.LoadUserAsync(_profiles, _sellers, CurrentUserId, ct));
    }

    /// <summary>204 / 400 (wrong current password or weak new password).</summary>
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request, CancellationToken ct)
    {
        var result = await _profiles.ChangePasswordAsync(CurrentUserId,
            new ChangePasswordDto { CurrentPassword = request.CurrentPassword, NewPassword = request.NewPassword }, ct);
        return result.Succeeded ? NoContent() : Failure(result);
    }
}

/// <summary>Delivery addresses of the signed-in user.</summary>
[Route("api/v1/addresses")]
public sealed class AddressesApiController : IdentityApiControllerBase
{
    private readonly IAddressService _addresses;

    public AddressesApiController(IAddressService addresses)
    {
        _addresses = addresses;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<AddressResponse>>> List(CancellationToken ct) =>
        Ok((await _addresses.ListAsync(CurrentUserId, ct)).Select(AddressResponse.From).ToList());

    [HttpGet("{addressId:int}")]
    public async Task<ActionResult<AddressResponse>> Get(int addressId, CancellationToken ct)
    {
        var address = await _addresses.GetAsync(CurrentUserId, addressId, ct);
        return address == null ? NotFoundProblem("Address not found.") : Ok(AddressResponse.From(address));
    }

    [HttpPost]
    public async Task<ActionResult<AddressResponse>> Create(AddressRequest request, CancellationToken ct)
    {
        var result = await _addresses.CreateAsync(CurrentUserId, request.ToDto(), ct);
        if (!result.Succeeded)
        {
            return Failure(result);
        }

        var created = AddressResponse.From(result.Data!);
        return CreatedAtAction(nameof(Get), new { addressId = created.AddressId }, created);
    }

    [HttpPut("{addressId:int}")]
    public async Task<ActionResult<AddressResponse>> Update(int addressId, AddressRequest request, CancellationToken ct)
    {
        var result = await _addresses.UpdateAsync(CurrentUserId, addressId, request.ToDto(), ct);
        if (!result.Succeeded)
        {
            return Failure(result);
        }

        return Ok(AddressResponse.From((await _addresses.GetAsync(CurrentUserId, addressId, ct))!));
    }

    /// <summary>204 / 404 / 409 (address used by an order).</summary>
    [HttpDelete("{addressId:int}")]
    public async Task<IActionResult> Delete(int addressId, CancellationToken ct)
    {
        var result = await _addresses.DeleteAsync(CurrentUserId, addressId, ct);
        return result.Succeeded ? NoContent() : Failure(result);
    }
}

/// <summary>Child profiles of the signed-in parent.</summary>
[Route("api/v1/children")]
public sealed class ChildrenApiController : IdentityApiControllerBase
{
    private readonly IChildProfileService _children;

    public ChildrenApiController(IChildProfileService children)
    {
        _children = children;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ChildResponse>>> List(CancellationToken ct) =>
        Ok((await _children.ListAsync(CurrentUserId, ct)).Select(ChildResponse.From).ToList());

    [HttpGet("{childId:int}")]
    public async Task<ActionResult<ChildResponse>> Get(int childId, CancellationToken ct)
    {
        var child = await _children.GetAsync(CurrentUserId, childId, ct);
        return child == null ? NotFoundProblem("Child profile not found.") : Ok(ChildResponse.From(child));
    }

    [HttpPost]
    public async Task<ActionResult<ChildResponse>> Create(ChildRequest request, CancellationToken ct)
    {
        var result = await _children.CreateAsync(CurrentUserId, request.ToDto(), ct);
        if (!result.Succeeded)
        {
            return Failure(result);
        }

        var created = ChildResponse.From(result.Data!);
        return CreatedAtAction(nameof(Get), new { childId = created.ChildId }, created);
    }

    [HttpPut("{childId:int}")]
    public async Task<ActionResult<ChildResponse>> Update(int childId, ChildRequest request, CancellationToken ct)
    {
        var result = await _children.UpdateAsync(CurrentUserId, childId, request.ToDto(), ct);
        if (!result.Succeeded)
        {
            return Failure(result);
        }

        return Ok(ChildResponse.From((await _children.GetAsync(CurrentUserId, childId, ct))!));
    }

    [HttpDelete("{childId:int}")]
    public async Task<IActionResult> Delete(int childId, CancellationToken ct)
    {
        var result = await _children.DeleteAsync(CurrentUserId, childId, ct);
        return result.Succeeded ? NoContent() : Failure(result);
    }
}
