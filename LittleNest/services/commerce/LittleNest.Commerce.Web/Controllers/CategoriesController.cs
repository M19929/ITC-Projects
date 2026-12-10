
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;

namespace LittleNest.Commerce.Web.Controllers
{
    public class CategoriesController : Controller
    {
        private readonly ICategoryService _categoryService;

        public CategoriesController(ICategoryService categoryService)
        {
            _categoryService = categoryService;
        }

        public async Task<IActionResult> Index()
        {
            var categories =
                await _categoryService.GetAllCategoriesAsync();

            return View(categories);
        }

        [HttpGet]
        public async Task<IActionResult> Create()
        {
            await PopulateParentCategoriesAsync();

            return View();
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Create(CreateCategoryDto dto)
        {
            if (!ModelState.IsValid)
            {
                await PopulateParentCategoriesAsync(dto.ParentCategoryId);
                return View(dto);
            }

            var result = await _categoryService.AddCategoryAsync(dto);

            if (!result)
            {
                ModelState.AddModelError(
                    string.Empty,
                    "Unable to create category. Please check the entered data."
                );

                await PopulateParentCategoriesAsync(dto.ParentCategoryId);
                return View(dto);
            }

            TempData["Success"] = "Category created successfully.";

            return RedirectToAction(nameof(Index));
        }

        [HttpGet]
        public async Task<IActionResult> Edit(int id)
        {
            var category =
                await _categoryService.GetCategoryByIdAsync(id);

            if (category == null)
                return NotFound();

            var dto = new UpdateCategoryDto
            {
                CategoryId = category.CategoryId,
                CategoryName = category.CategoryName,
                Description = category.Description,
                ParentCategoryId = category.ParentCategoryId
            };

            await PopulateParentCategoriesAsync(
                dto.ParentCategoryId,
                dto.CategoryId
            );

            return View(dto);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Edit(UpdateCategoryDto dto)
        {
            if (!ModelState.IsValid)
            {
                await PopulateParentCategoriesAsync(
                    dto.ParentCategoryId,
                    dto.CategoryId
                );

                return View(dto);
            }

            var result = await _categoryService.UpdateCategoryAsync(dto);

            if (!result)
            {
                ModelState.AddModelError(
                    string.Empty,
                    "Unable to update category. Please check the entered data."
                );

                await PopulateParentCategoriesAsync(
                    dto.ParentCategoryId,
                    dto.CategoryId
                );

                return View(dto);
            }

            TempData["Success"] = "Category updated successfully.";

            return RedirectToAction(nameof(Index));
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Delete(int id)
        {
            var result =
                await _categoryService.DeleteCategoryAsync(id);

            TempData[result ? "Success" : "Error"] = result
                ? "Category deleted successfully."
                : "Cannot delete this category because it has related products or subcategories.";

            return RedirectToAction(nameof(Index));
        }

        private async Task PopulateParentCategoriesAsync(
            int? selectedParentId = null,
            int? excludedCategoryId = null)
        {
            var categories =
                await _categoryService.GetAllCategoriesAsync();

            var availableCategories = categories
                .Where(c => c.CategoryId != excludedCategoryId)
                .OrderBy(c => c.CategoryName)
                .ToList();

            ViewBag.ParentCategories = new SelectList(
                availableCategories,
                nameof(CategoryDto.CategoryId),
                nameof(CategoryDto.CategoryName),
                selectedParentId
            );
        }
    }
}
