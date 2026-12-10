using System.Security.Claims;
using LittleNest.Identity.BLL.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Controllers;

[Authorize]
public class WishlistController : Controller
{
    private readonly IWishlistService _wishlist;

    public WishlistController(IWishlistService wishlist)
    {
        _wishlist = wishlist;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        var result = await _wishlist.GetAsync(CurrentUserId, cancellationToken);
        if (!result.Succeeded || result.Data == null)
        {
            TempData["Error"] = result.Error ?? "Wishlist could not be loaded.";
            return RedirectToAction("Index", "Home");
        }

        return View(result.Data);
    }

    [HttpPost]
    public async Task<IActionResult> Add(int productId, string? returnUrl, CancellationToken cancellationToken)
    {
        var result = await _wishlist.AddItemAsync(CurrentUserId, productId, cancellationToken);
        TempData[result.Succeeded ? "Success" : "Error"] = result.Succeeded
            ? "Product saved to your wishlist."
            : result.Error;

        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    public async Task<IActionResult> Remove(int productId, CancellationToken cancellationToken)
    {
        var result = await _wishlist.RemoveItemAsync(CurrentUserId, productId, cancellationToken);
        TempData[result.Succeeded ? "Success" : "Error"] = result.Succeeded
            ? "Product removed from your wishlist."
            : result.Error;
        return RedirectToAction(nameof(Index));
    }

    private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
}