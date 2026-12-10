
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.Web.ViewModels;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Commerce.Web.Controllers
{
    public class ProductCatalogController : Controller
    {
        private readonly IProductCatalogService _productCatalogService;
        private readonly IProductService _productService;

        public ProductCatalogController(
            IProductCatalogService productCatalogService,
            IProductService productService)
        {
            _productCatalogService = productCatalogService;
            _productService = productService;
        }

        [HttpGet]
        public async Task<IActionResult> Materials(int id)
        {
            if (id <= 0)
                return NotFound();

            var product = await _productService.GetProductByIdAsync(id);

            if (product == null)
                return NotFound();

            var allMaterials =
                await _productCatalogService.GetMaterialsAsync();

            var productMaterials =
                await _productCatalogService.GetProductMaterialsAsync(id);

            var model = new UpdateProductMaterialsViewModel
            {
                ProductId = id,
                Materials = allMaterials.Select(material =>
                {
                    var existing = productMaterials.FirstOrDefault(
                        pm => pm.MaterialId == material.MaterialId
                    );

                    return new ProductMaterialInputViewModel
                    {
                        MaterialId = material.MaterialId,
                        MaterialName = material.MaterialName,
                        IsSelected = existing != null,
                        Percentage = existing?.Percentage ?? 0
                    };
                }).ToList()
            };

            ViewBag.ProductName = product.ProductName;

            return View(model);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Materials(
            UpdateProductMaterialsViewModel model)
        {
            if (model == null || model.ProductId <= 0)
                return NotFound();

            var product =
                await _productService.GetProductByIdAsync(model.ProductId);

            if (product == null)
                return NotFound();

            if (model.Materials == null)
            {
                ModelState.AddModelError(
                    string.Empty,
                    "Invalid materials data."
                );

                model.Materials = new();
            }

            var allMaterials =
                await _productCatalogService.GetMaterialsAsync();

            var submittedIds = model.Materials
                .Select(m => m.MaterialId)
                .ToList();

            if (submittedIds.Distinct().Count() != submittedIds.Count ||
                submittedIds.Any(id =>
                    !allMaterials.Any(m => m.MaterialId == id)))
            {
                ModelState.AddModelError(
                    string.Empty,
                    "Invalid or duplicated material selection."
                );
            }

            if (!ModelState.IsValid)
            {
                await LoadMaterialsAsync(model);
                return View(model);
            }

            var selectedMaterials = model.Materials
                .Where(m => m.IsSelected)
                .Select(m => new ProductMaterialDto
                {
                    MaterialId = m.MaterialId,
                    Percentage = m.Percentage
                })
                .ToList();

            var result =
                await _productCatalogService.UpdateProductMaterialsAsync(
                    model.ProductId,
                    selectedMaterials
                );

            if (!result)
            {
                ModelState.AddModelError(
                    string.Empty,
                    "Unable to update product materials."
                );

                await LoadMaterialsAsync(model);
                return View(model);
            }

            TempData["Success"] =
                "Product materials updated successfully.";

            return RedirectToAction(
                "Details",
                "Products",
                new { id = model.ProductId }
            );
        }

        [HttpGet]
        public async Task<IActionResult> AgeGroups(int id)
        {
            if (id <= 0)
                return NotFound();

            var product = await _productService.GetProductByIdAsync(id);

            if (product == null)
                return NotFound();

            var allAgeGroups =
                await _productCatalogService.GetAgeGroupsAsync();

            var selectedIds =
                await _productCatalogService.GetProductAgeGroupIdsAsync(id);

            var model = new UpdateProductAgeGroupsViewModel
            {
                ProductId = id,

                AgeGroups = allAgeGroups.Select(group =>
                    new ProductAgeGroupInputViewModel
                    {
                        AgeGroupId = group.AgeGroupId,
                        GroupName = group.GroupName,
                        MinAgeMonths = group.MinAgeMonths,
                        MaxAgeMonths = group.MaxAgeMonths,
                        IsSelected = selectedIds.Contains(group.AgeGroupId)
                    }).ToList()
            };

            ViewBag.ProductName = product.ProductName;

            return View(model);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> AgeGroups(
            UpdateProductAgeGroupsViewModel model)
        {
            if (model == null || model.ProductId <= 0)
                return NotFound();

            var product =
                await _productService.GetProductByIdAsync(model.ProductId);

            if (product == null)
                return NotFound();

            if (model.AgeGroups == null)
            {
                ModelState.AddModelError(
                    string.Empty,
                    "Invalid age groups data."
                );

                model.AgeGroups = new();
            }

            var allGroups =
                await _productCatalogService.GetAgeGroupsAsync();

            var submittedIds = model.AgeGroups
                .Select(g => g.AgeGroupId)
                .ToList();

            if (submittedIds.Distinct().Count() != submittedIds.Count ||
                submittedIds.Any(id =>
                    !allGroups.Any(g => g.AgeGroupId == id)))
            {
                ModelState.AddModelError(
                    string.Empty,
                    "Invalid or duplicated age group selection."
                );
            }

            if (!ModelState.IsValid)
            {
                await LoadAgeGroupsAsync(model);
                return View(model);
            }

            var selectedAgeGroups = model.AgeGroups
                .Where(g => g.IsSelected)
                .Select(g => g.AgeGroupId)
                .ToList();

            var result =
                await _productCatalogService.UpdateProductAgeGroupsAsync(
                    model.ProductId,
                    selectedAgeGroups
                );

            if (!result)
            {
                ModelState.AddModelError(
                    string.Empty,
                    "Unable to update product age groups."
                );

                await LoadAgeGroupsAsync(model);
                return View(model);
            }

            TempData["Success"] =
                "Product age groups updated successfully.";

            return RedirectToAction(
                "Details",
                "Products",
                new { id = model.ProductId }
            );
        }

        private async Task LoadMaterialsAsync(
            UpdateProductMaterialsViewModel model)
        {
            var materials =
                await _productCatalogService.GetMaterialsAsync();

            var submittedMaterials = model.Materials
                .GroupBy(m => m.MaterialId)
                .ToDictionary(g => g.Key, g => g.First());

            model.Materials = materials.Select(material =>
            {
                submittedMaterials.TryGetValue(
                    material.MaterialId,
                    out var submitted
                );

                return new ProductMaterialInputViewModel
                {
                    MaterialId = material.MaterialId,
                    MaterialName = material.MaterialName,
                    IsSelected = submitted?.IsSelected ?? false,
                    Percentage = submitted?.Percentage ?? 0
                };
            }).ToList();

            ViewBag.ProductName =
                (await _productService.GetProductByIdAsync(model.ProductId))
                ?.ProductName;
        }

        private async Task LoadAgeGroupsAsync(
            UpdateProductAgeGroupsViewModel model)
        {
            var groups =
                await _productCatalogService.GetAgeGroupsAsync();

            var submittedGroups = model.AgeGroups
                .GroupBy(g => g.AgeGroupId)
                .ToDictionary(g => g.Key, g => g.First());

            model.AgeGroups = groups.Select(group =>
            {
                submittedGroups.TryGetValue(
                    group.AgeGroupId,
                    out var submitted
                );

                return new ProductAgeGroupInputViewModel
                {
                    AgeGroupId = group.AgeGroupId,
                    GroupName = group.GroupName,
                    MinAgeMonths = group.MinAgeMonths,
                    MaxAgeMonths = group.MaxAgeMonths,
                    IsSelected = submitted?.IsSelected ?? false
                };
            }).ToList();

            ViewBag.ProductName =
                (await _productService.GetProductByIdAsync(model.ProductId))
                ?.ProductName;
        }
    }
}
