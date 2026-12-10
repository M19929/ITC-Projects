
using LittleNest.Commerce.BLL.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Commerce.Web.Controllers
{
    public class OrdersController : Controller
    {
        private readonly IOrderService _orderService;

        public OrdersController(IOrderService orderService)
        {
            _orderService = orderService;
        }

        [HttpGet]
        public async Task<IActionResult> Details(int id, int userId)
        {
            if (id <= 0 || userId <= 0)
                return BadRequest();

            var order = await _orderService.GetOrderDetailsAsync(
                id,
                userId);

            if (order == null)
                return NotFound();

            return View(order);
        }
    }
}
