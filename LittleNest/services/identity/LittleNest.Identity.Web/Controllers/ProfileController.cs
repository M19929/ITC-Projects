using System.Security.Claims;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.Web.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Controllers;

[Authorize]
public class ProfileController : Controller
{
    private readonly IUserProfileService _profiles;

    public ProfileController(IUserProfileService profiles)
    {
        _profiles = profiles;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        var profile = await _profiles.GetAsync(CurrentUserId, cancellationToken);
        if (profile == null)
        {
            return NotFound();
        }

        return View(profile);
    }

    [HttpGet]
    public async Task<IActionResult> Edit(CancellationToken cancellationToken)
    {
        var profile = await _profiles.GetAsync(CurrentUserId, cancellationToken);
        if (profile == null)
        {
            return NotFound();
        }

        return View(new UpdateProfileViewModel
        {
            FullName = profile.FullName,
            Email = profile.Email,
            Phone = profile.Phone
        });
    }

    [HttpPost]
    public async Task<IActionResult> Edit(UpdateProfileViewModel model, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return View(model);
        }

        var result = await _profiles.UpdateAsync(CurrentUserId, new UpdateUserProfileDto
        {
            FullName = model.FullName,
            Email = model.Email,
            Phone = model.Phone
        }, cancellationToken);

        if (!result.Succeeded)
        {
            ModelState.AddModelError(string.Empty, result.Error ?? "Profile could not be updated.");
            return View(model);
        }

        TempData["Success"] = "Profile updated.";
        return RedirectToAction(nameof(Index));
    }

    [HttpGet]
    public IActionResult ChangePassword()
    {
        return View(new ChangePasswordViewModel());
    }

    [HttpPost]
    public async Task<IActionResult> ChangePassword(ChangePasswordViewModel model, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return View(model);
        }

        var result = await _profiles.ChangePasswordAsync(CurrentUserId, new ChangePasswordDto
        {
            CurrentPassword = model.CurrentPassword,
            NewPassword = model.NewPassword
        }, cancellationToken);

        if (!result.Succeeded)
        {
            ModelState.AddModelError(string.Empty, result.Error ?? "Password could not be changed.");
            return View(model);
        }

        TempData["Success"] = "Password changed.";
        return RedirectToAction(nameof(Index));
    }

    private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
}
