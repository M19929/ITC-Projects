using System.Security.Claims;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.Web.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Controllers;

[Authorize]
public class ChildrenController : Controller
{
    private readonly IChildProfileService _children;

    public ChildrenController(IChildProfileService children)
    {
        _children = children;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        var items = await _children.ListAsync(CurrentUserId, cancellationToken);
        return View(items);
    }

    [HttpGet]
    public IActionResult Create()
    {
        return View(new ChildProfileViewModel());
    }

    [HttpPost]
    public async Task<IActionResult> Create(ChildProfileViewModel model, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return View(model);
        }

        var result = await _children.CreateAsync(CurrentUserId, ToDto(model), cancellationToken);
        if (!result.Succeeded)
        {
            ModelState.AddModelError(string.Empty, result.Error ?? "Child profile could not be created.");
            return View(model);
        }

        TempData["Success"] = "Child profile created.";
        return RedirectToAction(nameof(Index));
    }

    [HttpGet]
    public async Task<IActionResult> Edit(int id, CancellationToken cancellationToken)
    {
        var child = await _children.GetAsync(CurrentUserId, id, cancellationToken);
        if (child == null)
        {
            return NotFound();
        }

        return View(new ChildProfileViewModel
        {
            ChildID = child.ChildID,
            ChildName = child.ChildName,
            DateOfBirth = child.DateOfBirth,
            Gender = child.Gender,
            Interests = child.Interests
        });
    }

    [HttpPost]
    public async Task<IActionResult> Edit(int id, ChildProfileViewModel model, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return View(model);
        }

        var result = await _children.UpdateAsync(CurrentUserId, id, ToDto(model), cancellationToken);
        if (!result.Succeeded)
        {
            ModelState.AddModelError(string.Empty, result.Error ?? "Child profile could not be updated.");
            return View(model);
        }

        TempData["Success"] = "Child profile updated.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        var result = await _children.DeleteAsync(CurrentUserId, id, cancellationToken);
        TempData[result.Succeeded ? "Success" : "Error"] = result.Succeeded
            ? "Child profile deleted."
            : result.Error;
        return RedirectToAction(nameof(Index));
    }

    private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private static ChildProfileWriteDto ToDto(ChildProfileViewModel model) => new()
    {
        ChildName = model.ChildName,
        DateOfBirth = model.DateOfBirth,
        Gender = model.Gender!.Value,
        Interests = model.Interests
    };
}
