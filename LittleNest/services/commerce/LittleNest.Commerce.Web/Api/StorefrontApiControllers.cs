using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;
using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using LittleNest.Shared.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.Web.Api;

// ---------------------------------------------------------------------------------------------
// Read models for the React storefront (added for the frontend integration).
//
// The existing /api/v1/products contract is unchanged. These endpoints add what a shop page
// needs in ONE request instead of 1 + 3N calls: store name, materials, age groups and the review
// summary. They are read-only EF Core projections (AsNoTracking, parameterised by EF), so there is
// no N+1 and no raw SQL. Reviews use the existing dbo.Reviews table (no schema change).
// ---------------------------------------------------------------------------------------------

public sealed record StorefrontMaterial(string MaterialName, decimal Percentage);

public sealed record StorefrontAgeGroup(int AgeGroupId, string GroupName, int MinAgeMonths, int MaxAgeMonths);

public sealed record StorefrontProductResponse(
    int ProductId,
    string ProductName,
    string? Description,
    decimal Price,
    int StockQuantity,
    string? Sku,
    bool IsAvailable,
    int? MinAgeMonths,
    int? MaxAgeMonths,
    int CategoryId,
    string? CategoryName,
    int SellerId,
    string StoreName,
    string? PrimaryImageUrl,
    IReadOnlyList<string> ImageUrls,
    IReadOnlyList<StorefrontMaterial> Materials,
    IReadOnlyList<StorefrontAgeGroup> AgeGroups,
    bool HasSmallParts,
    double AverageRating,
    int ReviewCount,
    DateTime? CreatedAt);

/// <summary>Public catalog read model: active products only, everything a card or product page shows.</summary>
[Route("api/v1/storefront/products")]
[AllowAnonymous]
public sealed class StorefrontProductsApiController : CommerceApiControllerBase
{
    /// <summary>Upper bound for one catalog page; the storefront filters, sorts and pages on the client.</summary>
    private const int MaxProducts = 500;

    private readonly LittleNestDbContext _db;
    private readonly ImageUrlBuilder _urls;

    public StorefrontProductsApiController(LittleNestDbContext db, ImageUrlBuilder urls)
    {
        _db = db;
        _urls = urls;
    }

    /// <summary>All active products (newest first), optionally narrowed to <c>ids</c> (comma separated, max 200).</summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<StorefrontProductResponse>>> List([FromQuery, StringLength(2000)] string? ids, CancellationToken ct)
    {
        var query = _db.Products.AsNoTracking().Where(p => p.IsActive);
        if (!string.IsNullOrWhiteSpace(ids))
        {
            var wanted = ids.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(s => int.TryParse(s, out var id) ? id : 0)
                .Where(id => id > 0)
                .Distinct()
                .Take(200)
                .ToList();
            if (wanted.Count == 0)
            {
                return FieldProblem("ids", "ids must be a comma-separated list of product ids.");
            }

            query = query.Where(p => wanted.Contains(p.ProductId));
        }

        var rows = await Project(query.OrderByDescending(p => p.CreatedAt).ThenByDescending(p => p.ProductId).Take(MaxProducts)).ToListAsync(ct);
        return Ok(rows.Select(Map).ToList());
    }

    /// <summary>One active product. 404 for unknown or inactive products.</summary>
    [HttpGet("{productId:int}")]
    public async Task<ActionResult<StorefrontProductResponse>> Get(int productId, CancellationToken ct)
    {
        var row = await Project(_db.Products.AsNoTracking().Where(p => p.ProductId == productId && p.IsActive)).FirstOrDefaultAsync(ct);
        return row == null ? NotFoundProblem("Product not found.") : Ok(Map(row));
    }

    private static IQueryable<RowDto> Project(IQueryable<Product> q) => q.Select(p => new RowDto
    {
        ProductId = p.ProductId,
        ProductName = p.ProductName,
        Description = p.Description,
        Price = p.Price,
        StockQuantity = p.StockQuantity,
        Sku = p.Sku,
        MinAgeMonths = p.MinAgeMonths,
        MaxAgeMonths = p.MaxAgeMonths,
        CategoryId = p.CategoryId,
        CategoryName = p.Category.CategoryName,
        SellerId = p.SellerId,
        StoreName = p.Seller.StoreName,
        CreatedAt = p.CreatedAt,
        Images = p.ProductImages.OrderByDescending(i => i.IsPrimary).ThenBy(i => i.ImageId).Select(i => i.ImageUrl).ToList(),
        Materials = p.ProductMaterials.OrderByDescending(m => m.Percentage).Select(m => new StorefrontMaterial(m.Material.MaterialName, m.Percentage)).ToList(),
        AgeGroups = p.AgeGroups.OrderBy(a => a.MinAgeMonths).Select(a => new StorefrontAgeGroup(a.AgeGroupId, a.GroupName, a.MinAgeMonths, a.MaxAgeMonths)).ToList(),
        HasSmallParts = p.ProductSafetyAssessments.Any(a => a.SourceReference == ProductSafetyResponse.SellerDeclaration && a.SafetyStatus == ProductSafetyResponse.SmallParts),
        Rating = p.Reviews.Select(r => (double?)r.Rating).Average(),
        ReviewCount = p.Reviews.Count()
    });

    private StorefrontProductResponse Map(RowDto r)
    {
        var images = r.Images.Select(u => _urls.Absolute(u)!).ToList();
        return new StorefrontProductResponse(r.ProductId, r.ProductName, r.Description, r.Price, r.StockQuantity, r.Sku,
            r.StockQuantity > 0, r.MinAgeMonths, r.MaxAgeMonths, r.CategoryId, r.CategoryName, r.SellerId, r.StoreName,
            images.FirstOrDefault(), images, r.Materials, r.AgeGroups, r.HasSmallParts, Math.Round(r.Rating ?? 0, 1), r.ReviewCount, r.CreatedAt);
    }

    private sealed class RowDto
    {
        public int ProductId { get; init; }
        public string ProductName { get; init; } = string.Empty;
        public string? Description { get; init; }
        public decimal Price { get; init; }
        public int StockQuantity { get; init; }
        public string? Sku { get; init; }
        public int? MinAgeMonths { get; init; }
        public int? MaxAgeMonths { get; init; }
        public int CategoryId { get; init; }
        public string? CategoryName { get; init; }
        public int SellerId { get; init; }
        public string StoreName { get; init; } = string.Empty;
        public DateTime? CreatedAt { get; init; }
        public List<string> Images { get; init; } = new();
        public List<StorefrontMaterial> Materials { get; init; } = new();
        public List<StorefrontAgeGroup> AgeGroups { get; init; } = new();
        public bool HasSmallParts { get; init; }
        public double? Rating { get; init; }
        public int ReviewCount { get; init; }
    }
}

public sealed class ReviewRequest
{
    [Range(1, 5)] public int Rating { get; init; }
    [StringLength(80)] public string? Title { get; init; }
    [Required, StringLength(1000, MinimumLength = 10)] public string Comment { get; init; } = string.Empty;
}

public sealed record ReviewResponse(int ReviewId, int ProductId, string Author, int Rating, string? Title, string Comment, bool VerifiedPurchase, DateTime? CreatedAt);

/// <summary>Product reviews: anyone can read, signed-in users write one review per product.</summary>
[Route("api/v1/products/{productId:int}/reviews")]
public sealed partial class ReviewsApiController : CommerceApiControllerBase
{
    private readonly LittleNestDbContext _db;
    private readonly ILogger<ReviewsApiController> _logger;

    public ReviewsApiController(LittleNestDbContext db, ILogger<ReviewsApiController> logger)
    {
        _db = db;
        _logger = logger;
    }

    /// <summary>Newest first, max 100. 404 if the product does not exist.</summary>
    [AllowAnonymous]
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ReviewResponse>>> List(int productId, CancellationToken ct)
    {
        if (!await _db.Products.AnyAsync(p => p.ProductId == productId, ct))
        {
            return NotFoundProblem("Product not found.");
        }

        var rows = await _db.Reviews.AsNoTracking()
            .Where(r => r.ProductId == productId)
            .OrderByDescending(r => r.CreatedAt).ThenByDescending(r => r.ReviewId)
            .Take(100)
            .Select(r => new
            {
                r.ReviewId,
                r.Rating,
                r.Comment,
                r.CreatedAt,
                r.User.FullName,
                Verified = _db.OrderItems.Any(oi => oi.ProductId == productId && oi.SellerOrder.Order.UserId == r.UserId)
            })
            .ToListAsync(ct);
        return Ok(rows.Select(r =>
        {
            var (title, body) = SplitComment(r.Comment);
            return new ReviewResponse(r.ReviewId, productId, PublicName(r.FullName), r.Rating, title, body, r.Verified, r.CreatedAt);
        }).ToList());
    }

    /// <summary>201 / 400 / 404 / 409 (already reviewed). Text is stored as plain text; markup is rejected.</summary>
    [HttpPost]
    public async Task<ActionResult<ReviewResponse>> Create(int productId, ReviewRequest request, CancellationToken ct)
    {
        var product = await _db.Products.AsNoTracking().Where(p => p.ProductId == productId).Select(p => new { p.IsActive }).FirstOrDefaultAsync(ct);
        if (product == null || !product.IsActive)
        {
            return NotFoundProblem("Product not found.");
        }

        var title = Clean(request.Title);
        var comment = Clean(request.Comment);
        if (Markup().IsMatch(request.Comment) || (request.Title != null && Markup().IsMatch(request.Title)))
        {
            return FieldProblem(nameof(request.Comment), "Reviews cannot contain HTML or angle brackets.");
        }

        if (comment.Length < 10)
        {
            return FieldProblem(nameof(request.Comment), "Please write at least 10 characters.");
        }

        var userId = CurrentUserId;

        // Check and insert in one transaction, holding a key-range lock on (product, user): two parallel posts
        // can no longer both pass the check and store duplicate reviews; the second one gets 409.
        await using var transaction = await _db.Database.BeginTransactionAsync(ct);
        await _db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT ReviewID FROM Reviews WITH (UPDLOCK, HOLDLOCK) WHERE ProductID = {productId} AND UserID = {userId}", ct);
        if (await _db.Reviews.AnyAsync(r => r.ProductId == productId && r.UserId == userId, ct))
        {
            return ConflictProblem("You have already reviewed this product.");
        }

        var review = new Review
        {
            ProductId = productId,
            UserId = userId,
            Rating = request.Rating,
            Comment = string.IsNullOrEmpty(title) ? comment : $"{title}\n{comment}",
            CreatedAt = DateTime.UtcNow
        };
        _db.Reviews.Add(review);
        await _db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        _logger.LogInformation("Review {ReviewId} added to product {ProductId} by user {UserId}", review.ReviewId, productId, userId);

        var author = await _db.Users.AsNoTracking().Where(u => u.UserId == userId).Select(u => u.FullName).FirstOrDefaultAsync(ct);
        var verified = await _db.OrderItems.AnyAsync(oi => oi.ProductId == productId && oi.SellerOrder.Order.UserId == userId, ct);
        var response = new ReviewResponse(review.ReviewId, productId, PublicName(author), review.Rating, string.IsNullOrEmpty(title) ? null : title, comment, verified, review.CreatedAt);
        return Created($"/api/v1/products/{productId}/reviews", response);
    }

    /// <summary>"Sara Ahmed" -> "Sara A." (no full names or emails in public responses).</summary>
    private static string PublicName(string? fullName)
    {
        var parts = (fullName ?? string.Empty).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return parts.Length switch
        {
            0 => "LittleNest parent",
            1 => parts[0],
            _ => $"{parts[0]} {char.ToUpperInvariant(parts[^1][0])}."
        };
    }

    private static (string? Title, string Body) SplitComment(string? comment)
    {
        var text = comment ?? string.Empty;
        var nl = text.IndexOf('\n');
        return nl > 0 && nl <= 80 ? (text[..nl], text[(nl + 1)..]) : (null, text);
    }

    /// <summary>Trim, drop control characters, collapse runs of spaces.</summary>
    private static string Clean(string? value) =>
        Spaces().Replace(ControlChars().Replace(value ?? string.Empty, string.Empty), " ").Trim();

    [GeneratedRegex(@"[<>]")]
    private static partial Regex Markup();

    [GeneratedRegex(@"[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮]")]
    private static partial Regex ControlChars();

    [GeneratedRegex(@"[ \t]{2,}")]
    private static partial Regex Spaces();
}

public sealed record AdminSellerOrderResponse(
    int SellerOrderId,
    int OrderId,
    DateTime? OrderDate,
    int SellerId,
    string StoreName,
    string Customer,
    decimal Subtotal,
    string Status,
    IReadOnlyList<OrderItemResponse> Items,
    IReadOnlyList<ShipmentResponse> Shipments);

/// <summary>Admin oversight across every store (the seller workspace only shows one store).</summary>
[Route("api/v1/admin/seller-orders")]
[Authorize(Roles = Roles.Admin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
public sealed class AdminSellerOrdersApiController : CommerceApiControllerBase
{
    private readonly LittleNestDbContext _db;
    private readonly ImageUrlBuilder _urls;

    public AdminSellerOrdersApiController(LittleNestDbContext db, ImageUrlBuilder urls)
    {
        _db = db;
        _urls = urls;
    }

    /// <summary>Newest first. <c>take</c> 1–500 (default 200).</summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<AdminSellerOrderResponse>>> List([FromQuery, Range(1, 500)] int take = 200, CancellationToken ct = default)
    {
        var rows = await _db.SellerOrders.AsNoTracking()
            .OrderByDescending(so => so.Order.OrderDate).ThenByDescending(so => so.SellerOrderId)
            .Take(take)
            .Select(so => new
            {
                so.SellerOrderId,
                so.OrderId,
                so.Order.OrderDate,
                so.SellerId,
                so.Seller.StoreName,
                Customer = so.Order.User.FullName,
                so.Subtotal,
                so.Status,
                Items = so.OrderItems.Select(i => new
                {
                    i.ProductId,
                    i.Product.ProductName,
                    Image = i.Product.ProductImages.OrderByDescending(im => im.IsPrimary).Select(im => im.ImageUrl).FirstOrDefault(),
                    i.Quantity,
                    i.UnitPrice
                }).ToList(),
                Shipments = so.Shipments.Select(s => new ShipmentResponse(s.ShipmentId, s.SellerOrderId, s.TrackingNumber, s.ShippingStatus, s.ShippedAt, s.DeliveredAt)).ToList()
            })
            .ToListAsync(ct);

        return Ok(rows.Select(r => new AdminSellerOrderResponse(
            r.SellerOrderId, r.OrderId, r.OrderDate, r.SellerId, r.StoreName, r.Customer, r.Subtotal, r.Status,
            r.Items.Select(i => new OrderItemResponse(i.ProductId, i.ProductName, _urls.Absolute(i.Image), i.Quantity, i.UnitPrice, i.UnitPrice * i.Quantity)).ToList(),
            r.Shipments)).ToList());
    }
}
