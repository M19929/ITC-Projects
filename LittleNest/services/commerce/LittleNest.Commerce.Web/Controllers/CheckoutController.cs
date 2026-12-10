
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.Web.ViewModels;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;

namespace LittleNest.Commerce.Web.Controllers
{
    public class CheckoutController : Controller
    {
        private readonly ICartService _cartService;
        private readonly IAddressService _addressService;
        private readonly IOrderService _orderService;

        public CheckoutController(
            ICartService cartService,
            IAddressService addressService,
            IOrderService orderService)
        {
            _cartService = cartService;
            _addressService = addressService;
            _orderService = orderService;
        }

        [HttpGet]
        public async Task<IActionResult> Index(int userId)
        {
            if (userId <= 0)
                return BadRequest();

            var cart = await _cartService.GetCartAsync(userId);

            if (cart == null || !cart.Items.Any())
            {
                TempData["ErrorMessage"] = "Your cart is empty.";
                return RedirectToAction("Index", "Cart", new { userId });
            }

            var addresses = await _addressService.GetUserAddressesAsync(userId);

            if (!addresses.Any())
            {
                TempData["ErrorMessage"] = "Please add an address first.";
                return RedirectToAction("Index", "Cart", new { userId });
            }

            var model = new CheckoutViewModel
            {
                UserId = userId,
                Addresses = addresses.Select(a => new SelectListItem
                {
                    Value = a.AddressId.ToString(),
                    Text = $"{a.City} - {a.Street} - {a.BuildingNumber}"
                }).ToList()
            };

            return View(model);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Index(CheckoutViewModel model)
        {
            var addresses = await _addressService
                .GetUserAddressesAsync(model.UserId);

            model.Addresses = addresses.Select(a => new SelectListItem
            {
                Value = a.AddressId.ToString(),
                Text = $"{a.City} - {a.Street} - {a.BuildingNumber}"
            }).ToList();

            if (!addresses.Any(a => a.AddressId == model.AddressId))
            {
                ModelState.AddModelError(
                    nameof(model.AddressId),
                    "Please select a valid address.");
            }

            if (!ModelState.IsValid)
                return View(model);

            var orderId = await _orderService.CheckoutAsync(
                new CheckoutDto
                {
                    UserId = model.UserId,
                    AddressId = model.AddressId,
                    PaymentMethod = model.PaymentMethod
                });

            if (!orderId.HasValue)
            {
                ModelState.AddModelError(
                    string.Empty,
                    "Checkout failed. Please check your cart and stock.");

                return View(model);
            }

            return RedirectToAction(
                nameof(Confirmation),
                new
                {
                    id = orderId.Value,
                    userId = model.UserId
                });
        }

        [HttpGet]
        public IActionResult Confirmation(int id, int userId)
        {
            if (id <= 0 || userId <= 0)
                return BadRequest();

            ViewBag.UserId = userId;

            return View(id);
        }
    }
}
