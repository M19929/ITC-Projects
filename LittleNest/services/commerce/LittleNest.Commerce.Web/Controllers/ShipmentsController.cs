
using LittleNest.Commerce.BLL.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Commerce.Web.Controllers
{
    public class ShipmentsController : Controller
    {
        private readonly IShipmentService _shipmentService;

        public ShipmentsController(IShipmentService shipmentService)
        {
            _shipmentService = shipmentService;
        }

        // Display shipments for a SellerOrder
        [HttpGet]
        public async Task<IActionResult> Index(int sellerOrderId)
        {
            if (sellerOrderId <= 0)
                return BadRequest();

            var shipments = await _shipmentService
                .GetShipmentsBySellerOrderIdAsync(sellerOrderId);

            return View(shipments);
        }

        // Update shipment status
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> UpdateStatus(
            int shipmentId,
            string shippingStatus,
            int sellerOrderId)
        {
            if (shipmentId <= 0 || sellerOrderId <= 0)
                return BadRequest();

            if (string.IsNullOrWhiteSpace(shippingStatus))
            {
                TempData["ErrorMessage"] = "Please select a valid shipment status.";

                return RedirectToAction(
                    nameof(Index),
                    new { sellerOrderId });
            }

            // Verify that the shipment belongs to this SellerOrder
            var shipment = await _shipmentService
                .GetShipmentByIdAsync(shipmentId);

            if (shipment == null ||
                shipment.SellerOrderId != sellerOrderId)
            {
                return NotFound();
            }

            // Update shipment status
            var result = await _shipmentService.UpdateShipmentStatusAsync(
                shipmentId,
                shippingStatus);

            if (result)
            {
                TempData["SuccessMessage"] =
                    "Shipment status updated successfully.";
            }
            else
            {
                TempData["ErrorMessage"] =
                    "Failed to update shipment status. Please check the selected status.";
            }

            return RedirectToAction(
                nameof(Index),
                new { sellerOrderId });
        }
    }
}
