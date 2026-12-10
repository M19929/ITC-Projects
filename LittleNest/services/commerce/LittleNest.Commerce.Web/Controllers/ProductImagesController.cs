
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.Web.ViewModels;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Commerce.Web.Controllers
{
    public class ProductImagesController : Controller
    {
        private readonly IProductImageService _imageService;
        private readonly IProductService _productService;
        private readonly IWebHostEnvironment _environment;

        private const long MaxFileSize = 5 * 1024 * 1024;

        private static readonly string[] AllowedExtensions =
        {
            ".jpg", ".jpeg", ".png", ".webp"
        };

        public ProductImagesController(
            IProductImageService imageService,
            IProductService productService,
            IWebHostEnvironment environment)
        {
            _imageService = imageService;
            _productService = productService;
            _environment = environment;
        }

        // GET: ProductImages/Index/5
        public async Task<IActionResult> Index(int id)
        {
            var product = await _productService.GetProductByIdAsync(id);

            if (product == null)
                return NotFound();

            ViewBag.Product = product;

            var images = await _imageService.GetProductImagesAsync(id);

            return View(images);
        }

        // GET: ProductImages/Upload/5
        public async Task<IActionResult> Upload(int id)
        {
            var product = await _productService.GetProductByIdAsync(id);

            if (product == null)
                return NotFound();

            ViewBag.ProductName = product.ProductName;

            return View(new ProductImageViewModel
            {
                ProductId = id
            });
        }

        // POST: ProductImages/Upload
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Upload(ProductImageViewModel model)
        {
            var product = await _productService.GetProductByIdAsync(
                model.ProductId);

            if (product == null)
                return NotFound();

            if (model.ImageFile == null || model.ImageFile.Length == 0)
            {
                ModelState.AddModelError(
                    "ImageFile",
                    "Please select an image.");
            }
            else
            {
                var extension = Path.GetExtension(
                    model.ImageFile.FileName).ToLowerInvariant();

                if (!AllowedExtensions.Contains(extension))
                {
                    ModelState.AddModelError(
                        "ImageFile",
                        "Only JPG, JPEG, PNG and WEBP images are allowed.");
                }

                if (model.ImageFile.Length > MaxFileSize)
                {
                    ModelState.AddModelError(
                        "ImageFile",
                        "Maximum image size is 5 MB.");
                }
            }

            if (!ModelState.IsValid)
            {
                ViewBag.ProductName = product.ProductName;
                return View(model);
            }

            var extensionName = Path.GetExtension(
                model.ImageFile!.FileName).ToLowerInvariant();

            var fileName = $"{Guid.NewGuid()}{extensionName}";

            var imagesFolder = Path.Combine(
                _environment.WebRootPath,
                "images",
                "products");

            Directory.CreateDirectory(imagesFolder);

            var filePath = Path.Combine(imagesFolder, fileName);

            try
            {
                using (var stream = new FileStream(filePath, FileMode.Create))
                {
                    await model.ImageFile.CopyToAsync(stream);
                }

                var imageUrl = $"/images/products/{fileName}";

                var result = await _imageService.AddImageAsync(
                    model.ProductId,
                    imageUrl,
                    model.IsPrimary);

                if (!result)
                {
                    System.IO.File.Delete(filePath);

                    ModelState.AddModelError(
                        "",
                        "Unable to save image information.");

                    ViewBag.ProductName = product.ProductName;
                    return View(model);
                }

                TempData["Success"] = "Image uploaded successfully.";

                return RedirectToAction(
                    nameof(Index),
                    new { id = model.ProductId });
            }
            catch
            {
                if (System.IO.File.Exists(filePath))
                    System.IO.File.Delete(filePath);

                ModelState.AddModelError(
                    "",
                    "An error occurred while uploading the image.");

                ViewBag.ProductName = product.ProductName;
                return View(model);
            }
        }

        // POST: ProductImages/SetPrimary
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> SetPrimary(
            int imageId,
            int productId)
        {
            var result = await _imageService.SetPrimaryImageAsync(
                imageId,
                productId);

            TempData[result ? "Success" : "Error"] = result
                ? "Primary image updated successfully."
                : "Unable to update primary image.";

            return RedirectToAction(nameof(Index), new { id = productId });
        }

        // POST: ProductImages/Delete
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Delete(int imageId, int productId)
        {
            var images = await _imageService.GetProductImagesAsync(productId);

            var image = images.FirstOrDefault(i => i.ImageId == imageId);

            if (image == null)
            {
                TempData["Error"] = "Image not found.";
                return RedirectToAction(nameof(Index), new { id = productId });
            }

            var fileName = Path.GetFileName(image.ImageUrl);

            var imagesFolder = Path.GetFullPath(
                Path.Combine(_environment.WebRootPath, "images", "products"));

            var filePath = Path.GetFullPath(
                Path.Combine(imagesFolder, fileName));

            if (!filePath.StartsWith(
                imagesFolder + Path.DirectorySeparatorChar,
                StringComparison.OrdinalIgnoreCase))
            {
                TempData["Error"] = "Invalid image path.";
                return RedirectToAction(nameof(Index), new { id = productId });
            }

            var result = await _imageService.DeleteImageAsync(imageId);

            if (!result)
            {
                TempData["Error"] = "Unable to delete image.";
                return RedirectToAction(nameof(Index), new { id = productId });
            }

            if (System.IO.File.Exists(filePath))
            {
                System.IO.File.Delete(filePath);
            }

            TempData["Success"] = "Image deleted successfully.";

            return RedirectToAction(nameof(Index), new { id = productId });
        }
    }
}
