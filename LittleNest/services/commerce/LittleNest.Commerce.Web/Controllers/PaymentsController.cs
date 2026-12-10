
using LittleNest.Commerce.BLL.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Commerce.Web.Controllers
{
    public class PaymentsController : Controller
    {
        private readonly IPaymentService _paymentService;

        public PaymentsController(IPaymentService paymentService)
        {
            _paymentService = paymentService;
        }

        // عرض كل عمليات الدفع الخاصة بطلب معين
        [HttpGet]
        public async Task<IActionResult> Index(int orderId)
        {
            if (orderId <= 0)
                return BadRequest("Invalid order ID.");

            var payments = await _paymentService.GetPaymentsByOrderIdAsync(orderId);

            ViewBag.OrderId = orderId;

            return View(payments);
        }

        // عرض تفاصيل عملية دفع
        [HttpGet]
        public async Task<IActionResult> Details(int id)
        {
            if (id <= 0)
                return BadRequest("Invalid payment ID.");

            var payment = await _paymentService.GetPaymentByIdAsync(id);

            if (payment == null)
                return NotFound();

            return View(payment);
        }

        // تحديث حالة الدفع
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> UpdateStatus(
            int paymentId,
            int orderId,
            string paymentStatus,
            string? transactionReference)
        {
            if (paymentId <= 0 || orderId <= 0)
                return BadRequest();

            var payment = await _paymentService.GetPaymentByIdAsync(paymentId);

            if (payment == null || payment.OrderId != orderId)
                return NotFound();

            var result = await _paymentService.UpdatePaymentStatusAsync(
                paymentId,
                paymentStatus,
                transactionReference);

            TempData[result ? "Success" : "Error"] = result
                ? "Payment status updated successfully."
                : "Unable to update payment status.";

            return RedirectToAction(nameof(Index), new { orderId });
        }
    }
}
