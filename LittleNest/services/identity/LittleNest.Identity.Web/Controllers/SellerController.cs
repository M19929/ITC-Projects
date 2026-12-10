using System.Security.Claims;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.DAL.Enums;
using LittleNest.Identity.Web.Authorization;
using LittleNest.Identity.Web.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Controllers;

[Authorize]
public class SellerController : Controller
{
    private readonly ISellerService _sellers;

    public SellerController(ISellerService sellers)
    {
        _sellers = sellers;
    }

    [HttpGet]
    public async Task<IActionResult> Status(CancellationToken cancellationToken)
    {
        var status = await _sellers.GetForUserAsync(CurrentUserId, cancellationToken);
        return View(status);
    }

    [HttpGet]
    public async Task<IActionResult> Apply(CancellationToken cancellationToken)
    {
        if (User.IsInRole(UserRole.Admin.ToString()))
        {
            TempData["Error"] = "Admin accounts cannot apply to become a seller.";
            return RedirectToAction(nameof(Status));
        }

        var status = await _sellers.GetForUserAsync(CurrentUserId, cancellationToken);
        if (status?.ApprovalStatus == ApprovalStatus.Approved)
        {
            return RedirectToAction(nameof(Store));
        }

        return View(new SellerApplicationViewModel
        {
            StoreName = status?.StoreName ?? string.Empty,
            StoreDescription = status?.StoreDescription
        });
    }

    [HttpPost]
    public async Task<IActionResult> Apply(SellerApplicationViewModel model, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return View(model);
        }

        var result = await _sellers.ApplyAsync(CurrentUserId, new SellerApplicationDto
        {
            StoreName = model.StoreName,
            StoreDescription = model.StoreDescription
        }, cancellationToken);

        if (!result.Succeeded)
        {
            ModelState.AddModelError(string.Empty, result.Error ?? "Application could not be submitted.");
            return View(model);
        }

        TempData["Success"] = "Seller application submitted. Your account stays a customer until an admin approves it.";
        return RedirectToAction(nameof(Status));
    }

    [Authorize(Policy = "ApprovedSeller")]
    [HttpGet]
    public async Task<IActionResult> Store(CancellationToken cancellationToken)
    {
        var status = await _sellers.GetForUserAsync(CurrentUserId, cancellationToken);
        if (status == null)
        {
            return RedirectToAction(nameof(Apply));
        }

        return View(new SellerApplicationViewModel
        {
            StoreName = status.StoreName,
            StoreDescription = status.StoreDescription
        });
    }

    [Authorize(Policy = "ApprovedSeller")]
    [HttpPost]
    public async Task<IActionResult> Store(SellerApplicationViewModel model, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return View(model);
        }

        var result = await _sellers.UpdateStoreAsync(CurrentUserId, new SellerApplicationDto
        {
            StoreName = model.StoreName,
            StoreDescription = model.StoreDescription
        }, cancellationToken);

        if (!result.Succeeded)
        {
            ModelState.AddModelError(string.Empty, result.Error ?? "Store profile could not be updated.");
            return View(model);
        }

        TempData["Success"] = "Store profile updated.";
        return RedirectToAction(nameof(Store));
    }

    private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
}
