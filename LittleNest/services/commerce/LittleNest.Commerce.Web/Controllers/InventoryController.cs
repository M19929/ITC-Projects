
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Commerce.Web.Controllers
{
    public class InventoryController : Controller
    {
        private readonly IInventoryService _inventoryService;

        public InventoryController(IInventoryService inventoryService)
        {
            _inventoryService = inventoryService;
        }

        // Display all products and their stock
        [HttpGet]
        public async Task<IActionResult> Index(int threshold = 5)
        {
            if (threshold < 0)
                threshold = 5;

            var products = await _inventoryService.GetAllProductsStockAsync();

            ViewBag.Threshold = threshold;

            return View(products);
        }

        // Display low stock products
        [HttpGet]
        public async Task<IActionResult> LowStock(int threshold = 5)
        {
            if (threshold < 0)
                return BadRequest("Invalid stock threshold.");

            var products = await _inventoryService
                .GetLowStockProductsAsync(threshold);

            ViewBag.Threshold = threshold;

            return View(products);
        }

        // Set an exact stock quantity
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> UpdateStock(UpdateStockDto dto)
        {
            if (!ModelState.IsValid)
            {
                TempData["Error"] = "Please enter a valid stock quantity.";
                return RedirectToAction(nameof(Index));
            }

            var result = await _inventoryService.UpdateStockQuantityAsync(dto);

            TempData[result ? "Success" : "Error"] = result
                ? "Stock quantity updated successfully."
                : "Unable to update stock quantity.";

            return RedirectToAction(nameof(Index));
        }

        // Increase or decrease stock
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> AdjustStock(
            int productId,
            int quantityChange)
        {
            if (productId <= 0 || quantityChange == 0)
            {
                TempData["Error"] = "Invalid stock adjustment.";
                return RedirectToAction(nameof(Index));
            }

            var result = await _inventoryService.AdjustStockQuantityAsync(
                productId,
                quantityChange);

            TempData[result ? "Success" : "Error"] = result
                ? "Stock adjusted successfully."
                : "Unable to adjust stock. Check the product and available quantity.";

            return RedirectToAction(nameof(Index));
        }
    }
}
