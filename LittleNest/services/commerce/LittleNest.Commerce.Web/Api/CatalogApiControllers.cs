using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.Web.Integration;
using LittleNest.Shared.Api;
using LittleNest.Shared.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.Web.Api;

[Authorize(AuthenticationSchemes = LittleNestAuth.ApiScheme)]
public abstract class CommerceApiControllerBase : ApiControllerBase
{
}

/// <summary>Product catalog: public reads, seller/admin writes (ownership checked live with Identity).</summary>
[Route("api/v1/products")]
public sealed class ProductsApiController : CommerceApiControllerBase
{
    private readonly IProductService _products;
    private readonly ICategoryService _categories;
    private readonly IProductImageService _images;
    private readonly IProductCatalogService _catalog;
    private readonly SellerAccessResolver _sellerAccess;
    private readonly ProductImageStorage _storage;
    private readonly ImageUrlBuilder _urls;
    private readonly ILogger<ProductsApiController> _logger;

    public ProductsApiController(
        IProductService products,
        ICategoryService categories,
        IProductImageService images,
        IProductCatalogService catalog,
        SellerAccessResolver sellerAccess,
        ProductImageStorage storage,
        ImageUrlBuilder urls,
        ILogger<ProductsApiController> logger)
    {
        _products = products;
        _categories = categories;
        _images = images;
        _catalog = catalog;
        _sellerAccess = sellerAccess;
        _storage = storage;
        _urls = urls;
        _logger = logger;
    }

    /// <summary>Active products with optional filters (keyword, categoryId, minPrice, maxPrice, ageMonths, materialId, inStockOnly).</summary>
    [AllowAnonymous]
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ProductResponse>>> Search([FromQuery] ProductQuery query)
    {
        if (query.MinPrice.HasValue && query.MaxPrice.HasValue && query.MinPrice > query.MaxPrice)
        {
            return FieldProblem(nameof(query.MinPrice), "minPrice cannot be greater than maxPrice.");
        }

        var products = await _products.SearchProductsAsync(new ProductSearchDto
        {
            Keyword = query.Keyword,
            CategoryId = query.CategoryId,
            MinPrice = query.MinPrice,
            MaxPrice = query.MaxPrice,
            AgeMonths = query.AgeMonths,
            MaterialId = query.MaterialId,
            InStockOnly = query.InStockOnly
        });
        return Ok(products.Select(p => ProductResponse.From(p, _urls)).ToList());
    }

    /// <summary>One product (also inactive ones, flagged by isActive=false). 404 if unknown.</summary>
    [AllowAnonymous]
    [HttpGet("{productId:int}")]
    public async Task<ActionResult<ProductResponse>> Get(int productId)
    {
        var product = await _products.GetProductByIdAsync(productId);
        return product == null ? NotFoundProblem("Product not found.") : Ok(ProductResponse.From(product, _urls));
    }

    /// <summary>Approved sellers (own store) or admins (must pass sellerId). 201 / 400 / 403 / 409 (duplicate SKU).</summary>
    [Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPost]
    public async Task<ActionResult<ProductResponse>> Create(ProductCreateRequest request, CancellationToken ct)
    {
        var access = await _sellerAccess.ResolveAsync(User, ct);
        if (!access.Allowed)
        {
            return ForbiddenProblem(access.DenialReason!);
        }

        var sellerId = access.IsAdmin ? request.SellerId : access.SellerId;
        if (sellerId == null)
        {
            return FieldProblem(nameof(request.SellerId), "Admins must specify sellerId when creating a product.");
        }

        var check = await ValidateWriteAsync(request, null);
        if (check != null)
        {
            return check;
        }

        var id = await _products.AddProductAsync(new CreateProductDto
        {
            ProductName = request.ProductName,
            Description = request.Description,
            Price = request.Price,
            StockQuantity = request.StockQuantity ?? 0,
            Sku = request.Sku,
            MinAgeMonths = request.MinAgeMonths,
            MaxAgeMonths = request.MaxAgeMonths,
            CategoryId = request.CategoryId,
            SellerId = sellerId.Value
        });
        if (id == null)
        {
            return BadRequestProblem("The product could not be created. Check the submitted values.");
        }

        _logger.LogInformation("Product {ProductId} created for seller {SellerId}", id, sellerId);
        var created = ProductResponse.From((await _products.GetProductByIdAsync(id.Value))!, _urls);
        return CreatedAtAction(nameof(Get), new { productId = created.ProductId }, created);
    }

    /// <summary>Owner seller or admin. 200 / 400 / 403 / 404 / 409.</summary>
    [Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPut("{productId:int}")]
    public async Task<ActionResult<ProductResponse>> Update(int productId, ProductUpdateRequest request, CancellationToken ct)
    {
        var (product, denied) = await LoadManagedProductAsync(productId, ct);
        if (denied != null)
        {
            return denied;
        }

        var check = await ValidateWriteAsync(request, productId);
        if (check != null)
        {
            return check;
        }

        // Stock: omitted = left as it is (orders keep changing it). With expectedStockQuantity the new value is
        // only written if the stock is still what the client saw; otherwise 409 and nothing is changed.
        var stock = request.StockQuantity;
        if (request.StockQuantity is int wanted && request.ExpectedStockQuantity is int expected)
        {
            stock = null;
            if (wanted != expected && !await _products.TrySetStockAsync(productId, expected, wanted))
            {
                var current = (await _products.GetProductByIdAsync(productId))?.StockQuantity;
                return ConflictProblem($"The stock changed since you opened this product (it is now {current}). Reload it and try again.");
            }
        }

        var ok = await _products.UpdateProductAsync(new UpdateProductDto
        {
            ProductId = product!.ProductId,
            ProductName = request.ProductName,
            Description = request.Description,
            Price = request.Price,
            StockQuantity = stock,
            Sku = request.Sku,
            IsActive = request.IsActive!.Value,
            MinAgeMonths = request.MinAgeMonths,
            MaxAgeMonths = request.MaxAgeMonths,
            CategoryId = request.CategoryId
        });
        return ok
            ? Ok(ProductResponse.From((await _products.GetProductByIdAsync(productId))!, _urls))
            : BadRequestProblem("The product could not be updated. Check the submitted values.");
    }

    /// <summary>Soft delete (isActive=false). 204 / 403 / 404.</summary>
    [Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpDelete("{productId:int}")]
    public async Task<IActionResult> Deactivate(int productId, CancellationToken ct)
    {
        var (_, denied) = await LoadManagedProductAsync(productId, ct);
        if (denied != null)
        {
            return denied;
        }

        await _products.DeactivateProductAsync(productId);
        return NoContent();
    }

    // ----- Images -----

    [AllowAnonymous]
    [HttpGet("{productId:int}/images")]
    public async Task<ActionResult<IReadOnlyList<ImageResponse>>> Images(int productId)
    {
        if (await _products.GetProductByIdAsync(productId) == null)
        {
            return NotFoundProblem("Product not found.");
        }

        return Ok((await _images.GetProductImagesAsync(productId)).Select(i => ImageResponse.From(i, _urls)).ToList());
    }

    /// <summary>multipart/form-data: file (jpg/jpeg/png/webp), isPrimary (optional). 201 / 400 / 403 / 404 / 413.</summary>
    [Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPost("{productId:int}/images")]
    [Consumes("multipart/form-data")]
    public async Task<ActionResult<ImageResponse>> UploadImage(int productId, IFormFile? file, [FromForm] bool isPrimary, CancellationToken ct)
    {
        var (_, denied) = await LoadManagedProductAsync(productId, ct);
        if (denied != null)
        {
            return denied;
        }

        var error = _storage.Validate(file);
        if (error != null)
        {
            return FieldProblem("file", error);
        }

        var (url, saveError) = await _storage.SaveAsync(file!, ct);
        if (saveError != null)
        {
            return FieldProblem("file", saveError);
        }

        if (!await _images.AddImageAsync(productId, url!, isPrimary))
        {
            _storage.TryDelete(url!);
            return BadRequestProblem("The image could not be saved.");
        }

        var image = (await _images.GetProductImagesAsync(productId)).First(i => i.ImageUrl == url);
        return CreatedAtAction(nameof(Images), new { productId }, ImageResponse.From(image, _urls));
    }

    [Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPut("{productId:int}/images/{imageId:int}/primary")]
    public async Task<ActionResult<IReadOnlyList<ImageResponse>>> SetPrimaryImage(int productId, int imageId, CancellationToken ct)
    {
        var (_, denied) = await LoadManagedProductAsync(productId, ct);
        if (denied != null)
        {
            return denied;
        }

        if (!await _images.SetPrimaryImageAsync(imageId, productId))
        {
            return NotFoundProblem("Image not found for this product.");
        }

        return Ok((await _images.GetProductImagesAsync(productId)).Select(i => ImageResponse.From(i, _urls)).ToList());
    }

    /// <summary>Deletes the image (and file). If it was primary, the next image becomes primary. 204 / 403 / 404.</summary>
    [Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpDelete("{productId:int}/images/{imageId:int}")]
    public async Task<IActionResult> DeleteImage(int productId, int imageId, CancellationToken ct)
    {
        var (_, denied) = await LoadManagedProductAsync(productId, ct);
        if (denied != null)
        {
            return denied;
        }

        var image = (await _images.GetProductImagesAsync(productId)).FirstOrDefault(i => i.ImageId == imageId);
        if (image == null)
        {
            return NotFoundProblem("Image not found for this product.");
        }

        await _images.DeleteImageAsync(imageId);
        _storage.TryDelete(image.ImageUrl);
        if (image.IsPrimary)
        {
            var next = (await _images.GetProductImagesAsync(productId)).FirstOrDefault();
            if (next != null)
            {
                await _images.SetPrimaryImageAsync(next.ImageId, productId);
            }
        }

        return NoContent();
    }

    // ----- Materials & age groups -----

    [AllowAnonymous]
    [HttpGet("{productId:int}/materials")]
    public async Task<ActionResult<IReadOnlyList<ProductMaterialResponse>>> Materials(int productId)
    {
        if (await _products.GetProductByIdAsync(productId) == null)
        {
            return NotFoundProblem("Product not found.");
        }

        return Ok((await _catalog.GetProductMaterialsAsync(productId))
            .Select(m => new ProductMaterialResponse(m.MaterialId, m.MaterialName, m.Percentage)).ToList());
    }

    /// <summary>Replaces the product's material composition. 200 / 400 (unknown material) / 403 / 404.</summary>
    [Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPut("{productId:int}/materials")]
    public async Task<ActionResult<IReadOnlyList<ProductMaterialResponse>>> SetMaterials(int productId, ProductMaterialsRequest request, CancellationToken ct)
    {
        var (_, denied) = await LoadManagedProductAsync(productId, ct);
        if (denied != null)
        {
            return denied;
        }

        var ok = await _catalog.UpdateProductMaterialsAsync(productId, request.Materials
            .Select(m => new ProductMaterialDto { MaterialId = m.MaterialId, Percentage = m.Percentage }).ToList());
        if (!ok)
        {
            return FieldProblem(nameof(request.Materials), "One or more materials do not exist.");
        }

        return await Materials(productId);
    }

    [AllowAnonymous]
    [HttpGet("{productId:int}/age-groups")]
    public async Task<ActionResult<IReadOnlyList<AgeGroupResponse>>> AgeGroups(int productId)
    {
        if (await _products.GetProductByIdAsync(productId) == null)
        {
            return NotFoundProblem("Product not found.");
        }

        var ids = await _catalog.GetProductAgeGroupIdsAsync(productId);
        return Ok((await _catalog.GetAgeGroupsAsync())
            .Where(a => ids.Contains(a.AgeGroupId))
            .Select(a => new AgeGroupResponse(a.AgeGroupId, a.GroupName, a.MinAgeMonths, a.MaxAgeMonths)).ToList());
    }

    /// <summary>Replaces the product's age groups. 200 / 400 (unknown id) / 403 / 404.</summary>
    [Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPut("{productId:int}/age-groups")]
    public async Task<ActionResult<IReadOnlyList<AgeGroupResponse>>> SetAgeGroups(int productId, ProductAgeGroupsRequest request, CancellationToken ct)
    {
        var (_, denied) = await LoadManagedProductAsync(productId, ct);
        if (denied != null)
        {
            return denied;
        }

        if (request.AgeGroupIds.Any(id => id <= 0) || request.AgeGroupIds.Distinct().Count() != request.AgeGroupIds.Count)
        {
            return FieldProblem(nameof(request.AgeGroupIds), "ageGroupIds must be distinct positive ids.");
        }

        if (!await _catalog.UpdateProductAgeGroupsAsync(productId, request.AgeGroupIds))
        {
            return FieldProblem(nameof(request.AgeGroupIds), "One or more age groups do not exist.");
        }

        return await AgeGroups(productId);
    }

    /// <summary>
    /// The seller's (or admin's) declaration whether the product contains small parts (choking hazard under 3).
    /// Stored in ProductSafetyAssessments (SourceReference "seller-declaration") + SafetyWarnings; no schema change.
    /// The storefront shows age warnings from it and the shopping assistant never suggests such products for babies.
    /// 200 / 403 / 404.
    /// </summary>
    [Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPut("{productId:int}/safety")]
    public async Task<ActionResult<ProductSafetyResponse>> SetSafety(int productId, ProductSafetyRequest request,
        [FromServices] LittleNest.Commerce.DAL.Data.LittleNestDbContext db, CancellationToken ct)
    {
        var (_, denied) = await LoadManagedProductAsync(productId, ct);
        if (denied != null)
        {
            return denied;
        }

        var declarations = await db.ProductSafetyAssessments
            .Include(a => a.SafetyWarnings)
            .Where(a => a.ProductId == productId && a.SourceReference == ProductSafetyResponse.SellerDeclaration)
            .ToListAsync(ct);
        db.SafetyWarnings.RemoveRange(declarations.SelectMany(a => a.SafetyWarnings));
        db.ProductSafetyAssessments.RemoveRange(declarations);

        var smallParts = request.HasSmallParts!.Value;
        var assessment = new LittleNest.Commerce.DAL.Entities.ProductSafetyAssessment
        {
            ProductId = productId,
            AssessedAt = DateTime.UtcNow,
            SourceReference = ProductSafetyResponse.SellerDeclaration,
            SafetyStatus = smallParts ? ProductSafetyResponse.SmallParts : ProductSafetyResponse.Clear,
            AssessmentResult = smallParts ? "Seller declares small parts." : "Seller declares no small parts."
        };
        if (smallParts)
        {
            assessment.SafetyWarnings.Add(new LittleNest.Commerce.DAL.Entities.SafetyWarning
            {
                Severity = "High",
                WarningText = "Contains small parts: choking hazard for children under 3."
            });
        }

        db.ProductSafetyAssessments.Add(assessment);
        await db.SaveChangesAsync(ct);
        _logger.LogInformation("Safety declaration for product {ProductId}: small parts = {SmallParts}", productId, smallParts);
        return Ok(new ProductSafetyResponse(productId, smallParts));
    }

    private async Task<(ProductDto? Product, ObjectResult? Denied)> LoadManagedProductAsync(int productId, CancellationToken ct)
    {
        var product = await _products.GetProductByIdAsync(productId);
        if (product == null)
        {
            return (null, NotFoundProblem("Product not found."));
        }

        var access = await _sellerAccess.ResolveAsync(User, ct);
        if (!access.Allowed)
        {
            return (null, ForbiddenProblem(access.DenialReason!));
        }

        return access.CanManage(product.SellerId)
            ? (product, null)
            : (null, ForbiddenProblem("You can only manage products of your own store."));
    }

    private async Task<ObjectResult?> ValidateWriteAsync(ProductWriteRequest request, int? productId)
    {
        if (await _categories.GetCategoryByIdAsync(request.CategoryId) == null)
        {
            return FieldProblem(nameof(request.CategoryId), "Category does not exist.");
        }

        if (await _products.SkuExistsAsync(request.Sku, productId))
        {
            return ConflictProblem($"SKU '{request.Sku.Trim()}' is already used by another product.");
        }

        return null;
    }
}

/// <summary>Category tree: public reads, admin writes.</summary>
[Route("api/v1/categories")]
public sealed class CategoriesApiController : CommerceApiControllerBase
{
    private readonly ICategoryService _categories;

    public CategoriesApiController(ICategoryService categories)
    {
        _categories = categories;
    }

    [AllowAnonymous]
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<CategoryResponse>>> List() =>
        Ok((await _categories.GetAllCategoriesAsync()).Select(CategoryResponse.From).ToList());

    [AllowAnonymous]
    [HttpGet("{categoryId:int}")]
    public async Task<ActionResult<CategoryResponse>> Get(int categoryId)
    {
        var category = await _categories.GetCategoryByIdAsync(categoryId);
        return category == null ? NotFoundProblem("Category not found.") : Ok(CategoryResponse.From(category));
    }

    [Authorize(Roles = Roles.Admin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPost]
    public async Task<ActionResult<CategoryResponse>> Create(CategoryRequest request)
    {
        if (request.ParentCategoryId.HasValue && await _categories.GetCategoryByIdAsync(request.ParentCategoryId.Value) == null)
        {
            return FieldProblem(nameof(request.ParentCategoryId), "Parent category does not exist.");
        }

        if (await NameTakenAsync(request.CategoryName, request.ParentCategoryId, exceptId: null))
        {
            return ConflictProblem($"A category named '{request.CategoryName.Trim()}' already exists at this level.");
        }

        if (!await _categories.AddCategoryAsync(new CreateCategoryDto
            {
                CategoryName = request.CategoryName,
                Description = request.Description,
                ParentCategoryId = request.ParentCategoryId
            }))
        {
            return BadRequestProblem("The category could not be created.");
        }

        var created = (await _categories.GetAllCategoriesAsync())
            .Where(c => c.CategoryName == request.CategoryName.Trim() && c.ParentCategoryId == request.ParentCategoryId)
            .OrderByDescending(c => c.CategoryId)
            .First();
        return CreatedAtAction(nameof(Get), new { categoryId = created.CategoryId }, CategoryResponse.From(created));
    }

    [Authorize(Roles = Roles.Admin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPut("{categoryId:int}")]
    public async Task<ActionResult<CategoryResponse>> Update(int categoryId, CategoryRequest request)
    {
        if (await _categories.GetCategoryByIdAsync(categoryId) == null)
        {
            return NotFoundProblem("Category not found.");
        }

        if (await NameTakenAsync(request.CategoryName, request.ParentCategoryId, exceptId: categoryId))
        {
            return ConflictProblem($"A category named '{request.CategoryName.Trim()}' already exists at this level.");
        }

        if (!await _categories.UpdateCategoryAsync(new UpdateCategoryDto
            {
                CategoryId = categoryId,
                CategoryName = request.CategoryName,
                Description = request.Description,
                ParentCategoryId = request.ParentCategoryId
            }))
        {
            return FieldProblem(nameof(request.ParentCategoryId), "Invalid parent category (missing, itself, or a descendant).");
        }

        return Ok(CategoryResponse.From((await _categories.GetCategoryByIdAsync(categoryId))!));
    }

    /// <summary>204 / 404 / 409 when the category still has products or subcategories.</summary>
    [Authorize(Roles = Roles.Admin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpDelete("{categoryId:int}")]
    public async Task<IActionResult> Delete(int categoryId)
    {
        if (await _categories.GetCategoryByIdAsync(categoryId) == null)
        {
            return NotFoundProblem("Category not found.");
        }

        return await _categories.DeleteCategoryAsync(categoryId)
            ? NoContent()
            : ConflictProblem("The category still has products or subcategories.");
    }

    /// <summary>Category names are unique (case-insensitive) among siblings so menus never show duplicates.</summary>
    private async Task<bool> NameTakenAsync(string name, int? parentId, int? exceptId) =>
        (await _categories.GetAllCategoriesAsync()).Any(c =>
            c.CategoryId != exceptId &&
            c.ParentCategoryId == parentId &&
            string.Equals(c.CategoryName.Trim(), name.Trim(), StringComparison.OrdinalIgnoreCase));
}

/// <summary>Reference lists used by product forms and filters.</summary>
[Route("api/v1")]
public sealed class ReferenceDataApiController : CommerceApiControllerBase
{
    private readonly IProductCatalogService _catalog;

    public ReferenceDataApiController(IProductCatalogService catalog)
    {
        _catalog = catalog;
    }

    [AllowAnonymous]
    [HttpGet("materials")]
    public async Task<ActionResult<IReadOnlyList<MaterialResponse>>> Materials() =>
        Ok((await _catalog.GetMaterialsAsync()).Select(m => new MaterialResponse(m.MaterialId, m.MaterialName, m.Description)).ToList());

    [AllowAnonymous]
    [HttpGet("age-groups")]
    public async Task<ActionResult<IReadOnlyList<AgeGroupResponse>>> AgeGroups() =>
        Ok((await _catalog.GetAgeGroupsAsync()).Select(a => new AgeGroupResponse(a.AgeGroupId, a.GroupName, a.MinAgeMonths, a.MaxAgeMonths)).ToList());

    [AllowAnonymous]
    [HttpGet("payment-methods")]
    public ActionResult<IReadOnlyList<string>> PaymentMethods() => Ok(LittleNest.Commerce.BLL.Services.OrderService.PaymentMethods);
}
