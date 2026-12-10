
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.Web.ViewModels;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Commerce.Web.Controllers
{
    public class CartController : Controller
    {
        private readonly ICartService _cartService;

        public CartController(ICartService cartService)
        {
            _cartService = cartService;
        }

        // GET: Cart/Index?userId=1
        [HttpGet]
        public async Task<IActionResult> Index(int userId)
        {
            if (userId <= 0)
                return BadRequest("Invalid User ID.");

            var cart = await _cartService.GetCartAsync(userId);

            if (cart == null)
                return NotFound();

            return View(cart);
        }

        // POST: Cart/Add
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Add(AddToCartViewModel model)
        {
            if (!ModelState.IsValid)
            {
                TempData["Error"] = "Please enter valid product information.";
                return RedirectToAction(
                    "Details",
                    "Products",
                    new { id = model.ProductId });
            }

            var dto = new AddToCartDto
            {
                UserId = model.UserId,
                ProductId = model.ProductId,
                Quantity = model.Quantity
            };

            var result = await _cartService.AddToCartAsync(dto);

            if (!result)
            {
                TempData["Error"] =
                    "Product could not be added. Check product availability and stock.";

                return RedirectToAction(
                    "Details",
                    "Products",
                    new { id = model.ProductId });
            }

            TempData["Success"] = "Product added to cart successfully.";

            return RedirectToAction(
                nameof(Index),
                new { userId = model.UserId });
        }

        // POST: Cart/Update
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Update(
            int userId,
            int productId,
            int quantity)
        {
            var result = await _cartService.UpdateQuantityAsync(
                userId,
                productId,
                quantity);

            if (!result)
            {
                TempData["Error"] =
                    "Quantity could not be updated. Check the available stock.";
            }
            else
            {
                TempData["Success"] = "Cart quantity updated successfully.";
            }

            return RedirectToAction(nameof(Index), new { userId });
        }

        // POST: Cart/Remove
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Remove(
            int userId,
            int productId)
        {
            var result = await _cartService.RemoveItemAsync(
                userId,
                productId);

            if (!result)
            {
                TempData["Error"] = "Product could not be removed from cart.";
            }
            else
            {
                TempData["Success"] = "Product removed from cart.";
            }

            return RedirectToAction(nameof(Index), new { userId });
        }

        // POST: Cart/Clear
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Clear(int userId)
        {
            var result = await _cartService.ClearCartAsync(userId);

            if (!result)
            {
                TempData["Error"] = "Unable to clear the cart.";
            }
            else
            {
                TempData["Success"] = "Cart cleared successfully.";
            }

            return RedirectToAction(nameof(Index), new { userId });
        }
    }
}
