
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using LittleNest.Commerce.DAL.Data;

namespace LittleNest.Commerce.Web.Controllers
{
    public class HomeController : Controller
    {
        private readonly LittleNestDbContext _context;

        public HomeController(LittleNestDbContext context)
        {
            _context = context;
        }

        public async Task<IActionResult> Index()
        {
            bool connected = await _context.Database.CanConnectAsync();

            return Content(
                connected
                    ? "LittleNest Database Connected Successfully!"
                    : "Database Connection Failed!"
            );
        }
    }
}
