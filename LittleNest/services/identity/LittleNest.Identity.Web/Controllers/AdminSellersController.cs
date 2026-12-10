using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.DAL.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Controllers;

[Authorize(Roles = nameof(UserRole.Admin))]
public class AdminSellersController : Controller
{
    private readonly ISellerService _sellers;

    public AdminSellersController(ISellerService sellers)
    {
        _sellers = sellers;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        var items = await _sellers.ListAsync(cancellationToken);
        return View(items);
    }

    [HttpPost]
    public async Task<IActionResult> Approve(int id, CancellationToken cancellationToken)
    {
        var result = await _sellers.ApproveAsync(id, cancellationToken);
        TempData[result.Succeeded ? "Success" : "Error"] = result.Succeeded
            ? "Seller approved. They should sign in again if their navigation still shows the customer role."
            : result.Error;
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    public async Task<IActionResult> Reject(int id, CancellationToken cancellationToken)
    {
        var result = await _sellers.RejectAsync(id, cancellationToken);
        TempData[result.Succeeded ? "Success" : "Error"] = result.Succeeded
            ? "Seller application rejected. The account remains a customer."
            : result.Error;
        return RedirectToAction(nameof(Index));
    }
}
