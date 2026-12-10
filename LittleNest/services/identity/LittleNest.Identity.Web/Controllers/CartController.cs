using System.Security.Claims;
using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.Web.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Controllers;

[Authorize]
public class CartController : Controller
{
    private readonly ICartService _cart;

    public CartController(ICartService cart)
    {
        _cart = cart;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        var result = await _cart.GetAsync(CurrentUserId, cancellationToken);
        if (!result.Succeeded || result.Data == null)
        {
            TempData["Error"] = result.Error ?? "Cart could not be loaded.";
            return RedirectToAction("Index", "Home");
        }

        ViewBag.AddItem = new CartQuantityViewModel();
        return View(result.Data);
    }

    [HttpPost]
    public async Task<IActionResult> Add(CartQuantityViewModel model, string? returnUrl, CancellationToken cancellationToken)
    {
        var result = await _cart.AddItemAsync(CurrentUserId, model.ProductId, model.Quantity, cancellationToken);
        TempData[result.Succeeded ? "Success" : "Error"] = result.Succeeded
            ? "Product added to your cart."
            : result.Error;

        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    public async Task<IActionResult> Update(int productId, int quantity, CancellationToken cancellationToken)
    {
        var result = await _cart.UpdateQuantityAsync(CurrentUserId, productId, quantity, cancellationToken);
        TempData[result.Succeeded ? "Success" : "Error"] = result.Succeeded
            ? "Cart quantity updated."
            : result.Error;
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    public async Task<IActionResult> Remove(int productId, CancellationToken cancellationToken)
    {
        var result = await _cart.RemoveItemAsync(CurrentUserId, productId, cancellationToken);
        TempData[result.Succeeded ? "Success" : "Error"] = result.Succeeded
            ? "Product removed from your cart."
            : result.Error;
        return RedirectToAction(nameof(Index));
    }

    private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
}
