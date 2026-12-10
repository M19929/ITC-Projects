
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.Web.ViewModels;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Rendering;


namespace LittleNest.Commerce.Web.Controllers
{
    public class ProductsController : Controller
    {
        private readonly IProductService _productService;
        private readonly ICategoryService _categoryService;
        private readonly IProductCatalogService _productCatalogService;

        public ProductsController(
     IProductService productService,
     ICategoryService categoryService,
     IProductCatalogService productCatalogService)
        {
            _productService = productService;
            _categoryService = categoryService;
            _productCatalogService = productCatalogService;
        }

        // GET: Products
        public async Task<IActionResult> Index()
        {
            var products = await _productService.GetAllProductsAsync();
            return View(products);
        }

        // GET: Products/Details/5
        public async Task<IActionResult> Details(int id)
        {
            var product = await _productService.GetProductByIdAsync(id);

            if (product == null)
                return NotFound();

            return View(product);
        }

        // GET: Products/Create
        public async Task<IActionResult> Create()
        {
            await LoadCategoriesAsync();
            return View(new CreateProductViewModel());
        }

        // POST: Products/Create
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Create(CreateProductViewModel model)
        {
            if (model.MinAgeMonths.HasValue &&
                model.MaxAgeMonths.HasValue &&
                model.MinAgeMonths > model.MaxAgeMonths)
            {
                ModelState.AddModelError(
                    "MaxAgeMonths",
                    "Maximum age must be greater than or equal to minimum age.");
            }

            if (!ModelState.IsValid)
            {
                await LoadCategoriesAsync();
                return View(model);
            }

            var dto = new CreateProductDto
            {
                ProductName = model.ProductName,
                Description = model.Description,
                Price = model.Price,
                StockQuantity = model.StockQuantity,
                Sku = model.Sku,
                MinAgeMonths = model.MinAgeMonths,
                MaxAgeMonths = model.MaxAgeMonths,
                CategoryId = model.CategoryId,
                SellerId = model.SellerId
            };

            var result = await _productService.AddProductAsync(dto);

            if (result == null)
            {
                ModelState.AddModelError(
                    "",
                    "Unable to add product. Please check the entered data (a unique SKU is required).");

                await LoadCategoriesAsync();
                return View(model);
            }

            TempData["Success"] = "Product added successfully.";

            return RedirectToAction(nameof(Index));
        }

        // GET: Products/Edit/5
        public async Task<IActionResult> Edit(int id)
        {
            var product = await _productService.GetProductByIdAsync(id);

            if (product == null)
                return NotFound();

            var model = new UpdateProductViewModel
            {
                ProductId = product.ProductId,
                ProductName = product.ProductName,
                Description = product.Description,
                Price = product.Price,
                StockQuantity = product.StockQuantity,
                Sku = product.Sku,
                IsActive = product.IsActive,
                MinAgeMonths = product.MinAgeMonths,
                MaxAgeMonths = product.MaxAgeMonths,
                CategoryId = product.CategoryId
            };

            await LoadCategoriesAsync();

            return View(model);
        }

        // POST: Products/Edit
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Edit(UpdateProductViewModel model)
        {
            if (model.MinAgeMonths.HasValue &&
                model.MaxAgeMonths.HasValue &&
                model.MinAgeMonths > model.MaxAgeMonths)
            {
                ModelState.AddModelError(
                    "MaxAgeMonths",
                    "Maximum age must be greater than or equal to minimum age.");
            }

            if (!ModelState.IsValid)
            {
                await LoadCategoriesAsync();
                return View(model);
            }

            var dto = new UpdateProductDto
            {
                ProductId = model.ProductId,
                ProductName = model.ProductName,
                Description = model.Description,
                Price = model.Price,
                StockQuantity = model.StockQuantity,
                Sku = model.Sku,
                IsActive = model.IsActive,
                MinAgeMonths = model.MinAgeMonths,
                MaxAgeMonths = model.MaxAgeMonths,
                CategoryId = model.CategoryId
            };

            var result = await _productService.UpdateProductAsync(dto);

            if (!result)
            {
                ModelState.AddModelError(
                    "",
                    "Unable to update product.");

                await LoadCategoriesAsync();
                return View(model);
            }

            TempData["Success"] = "Product updated successfully.";

            return RedirectToAction(nameof(Index));
        }

        // POST: Products/Deactivate/5
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Deactivate(int id)
        {
            var result = await _productService.DeactivateProductAsync(id);

            if (!result)
            {
                TempData["Error"] = "Product not found or could not be deactivated.";
                return RedirectToAction(nameof(Index));
            }

            TempData["Success"] = "Product deactivated successfully.";

            return RedirectToAction(nameof(Index));
        }
        // GET: Products/Search
        [HttpGet]
        public async Task<IActionResult> Search(ProductSearchDto search)
        {
            // Get filtered products
            var products = await _productService.SearchProductsAsync(search);

            // Load categories
            var categories = await _categoryService.GetAllCategoriesAsync();

            ViewBag.Categories = new SelectList(
                categories,
                "CategoryId",
                "CategoryName",
                search.CategoryId
            );

            // Load materials
            var materials = await _productCatalogService.GetMaterialsAsync();

            ViewBag.Materials = new SelectList(
                materials,
                "MaterialId",
                "MaterialName",
                search.MaterialId
            );

            return View(products);
        }
        // Load categories for dropdown lists
        private async Task LoadCategoriesAsync()
        {
            var categories =
                await _categoryService.GetAllCategoriesAsync();

            ViewBag.Categories = categories
                .Select(c => new SelectListItem
                {
                    Value = c.CategoryId.ToString(),
                    Text = c.CategoryName
                })
                .ToList();
        }
    }
}
