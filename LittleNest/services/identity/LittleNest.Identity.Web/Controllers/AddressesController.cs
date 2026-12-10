using System.Security.Claims;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.Web.ViewModels;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Controllers;

[Authorize]
public class AddressesController : Controller
{
    private readonly IAddressService _addresses;

    public AddressesController(IAddressService addresses)
    {
        _addresses = addresses;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        var items = await _addresses.ListAsync(CurrentUserId, cancellationToken);
        return View(items);
    }

    [HttpGet]
    public IActionResult Create()
    {
        return View(new AddressViewModel());
    }

    [HttpPost]
    public async Task<IActionResult> Create(AddressViewModel model, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return View(model);
        }

        var result = await _addresses.CreateAsync(CurrentUserId, ToDto(model), cancellationToken);
        if (!result.Succeeded)
        {
            ModelState.AddModelError(string.Empty, result.Error ?? "Address could not be created.");
            return View(model);
        }

        TempData["Success"] = "Address saved.";
        return RedirectToAction(nameof(Index));
    }

    [HttpGet]
    public async Task<IActionResult> Edit(int id, CancellationToken cancellationToken)
    {
        var address = await _addresses.GetAsync(CurrentUserId, id, cancellationToken);
        if (address == null)
        {
            return NotFound();
        }

        return View(new AddressViewModel
        {
            AddressID = address.AddressID,
            City = address.City,
            Street = address.Street,
            BuildingNumber = address.BuildingNumber,
            ApartmentNumber = address.ApartmentNumber,
            PostalCode = address.PostalCode
        });
    }

    [HttpPost]
    public async Task<IActionResult> Edit(int id, AddressViewModel model, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return View(model);
        }

        var result = await _addresses.UpdateAsync(CurrentUserId, id, ToDto(model), cancellationToken);
        if (!result.Succeeded)
        {
            ModelState.AddModelError(string.Empty, result.Error ?? "Address could not be updated.");
            return View(model);
        }

        TempData["Success"] = "Address updated.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        var result = await _addresses.DeleteAsync(CurrentUserId, id, cancellationToken);
        TempData[result.Succeeded ? "Success" : "Error"] = result.Succeeded
            ? "Address deleted."
            : result.Error;
        return RedirectToAction(nameof(Index));
    }

    private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private static AddressWriteDto ToDto(AddressViewModel model) => new()
    {
        City = model.City,
        Street = model.Street,
        BuildingNumber = model.BuildingNumber,
        ApartmentNumber = model.ApartmentNumber,
        PostalCode = model.PostalCode
    };
}
