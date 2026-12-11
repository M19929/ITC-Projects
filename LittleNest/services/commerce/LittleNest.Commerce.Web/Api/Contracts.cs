using System.ComponentModel.DataAnnotations;
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Shared.Configuration;

namespace LittleNest.Commerce.Web.Api;

// ---------------------------------------------------------------------------------------------
// Request/response contracts of the Commerce API (/api/v1). camelCase JSON, ISO 8601 UTC dates,
// absolute image URLs. Limits match the database columns (decimal(10,2), SKU 100, name 200, ...).
// Status values are strings:
//   orderStatus:    Pending | Processing | Shipped | PartiallyShipped | InTransit | PartiallyDelivered | Delivered | Cancelled
//   shippingStatus: Pending | Shipped | InTransit | Delivered | Cancelled
//   paymentStatus:  Pending | Paid | Failed | Refunded
//   paymentMethod:  CashOnDelivery | CreditCard | DebitCard | Wallet
// ---------------------------------------------------------------------------------------------

public sealed class ImageUrlBuilder
{
    private readonly Uri _publicBase;

    public ImageUrlBuilder(LittleNestSettings settings)
    {
        _publicBase = settings.CommercePublicUrl;
    }

    public string? Absolute(string? relative) =>
        string.IsNullOrWhiteSpace(relative) ? null
        : Uri.TryCreate(relative, UriKind.Absolute, out var abs) && (abs.Scheme == Uri.UriSchemeHttp || abs.Scheme == Uri.UriSchemeHttps) ? abs.ToString()
        : new Uri(_publicBase, relative.TrimStart('/')).ToString();
}

public sealed class ProductQuery
{
    [StringLength(100)] public string? Keyword { get; init; }
    [Range(1, int.MaxValue)] public int? CategoryId { get; init; }
    [Range(0, 99_999_999.99)] public decimal? MinPrice { get; init; }
    [Range(0, 99_999_999.99)] public decimal? MaxPrice { get; init; }
    [Range(0, 600)] public int? AgeMonths { get; init; }
    [Range(1, int.MaxValue)] public int? MaterialId { get; init; }
    public bool InStockOnly { get; init; }
}

public class ProductWriteRequest : IValidatableObject
{
    [Required, StringLength(200)] public string ProductName { get; init; } = string.Empty;
    [StringLength(2000)] public string? Description { get; init; }
    [Range(0.01, 99_999_999.99)] public decimal Price { get; init; }
    /// <summary>Create: initial stock (default 0). Update: omit to leave the stock as it is.</summary>
    [Range(0, int.MaxValue)] public int? StockQuantity { get; init; }
    [Required, StringLength(100, MinimumLength = 1)] public string Sku { get; init; } = string.Empty;
    [Range(0, 600)] public int? MinAgeMonths { get; init; }
    [Range(0, 600)] public int? MaxAgeMonths { get; init; }
    [Range(1, int.MaxValue)] public int CategoryId { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (MinAgeMonths.HasValue && MaxAgeMonths.HasValue && MinAgeMonths > MaxAgeMonths)
        {
            yield return new ValidationResult("minAgeMonths cannot be greater than maxAgeMonths.", new[] { nameof(MinAgeMonths) });
        }
    }
}

public sealed class ProductCreateRequest : ProductWriteRequest
{
    /// <summary>Admins only: the seller that owns the product. Ignored for sellers (their own id is used).</summary>
    [Range(1, int.MaxValue)] public int? SellerId { get; init; }
}

public sealed class ProductUpdateRequest : ProductWriteRequest
{
    [Required] public bool? IsActive { get; init; }

    /// <summary>
    /// Optional: the stock the client last saw. With it, stockQuantity is written only if the stock is still
    /// this value (409 otherwise), so a form opened before some orders came in cannot undo their stock changes.
    /// </summary>
    [Range(0, int.MaxValue)] public int? ExpectedStockQuantity { get; init; }
}

public sealed record ProductResponse(
    int ProductId,
    string ProductName,
    string? Description,
    decimal Price,
    int StockQuantity,
    string? Sku,
    bool IsActive,
    bool IsAvailable,
    int? MinAgeMonths,
    int? MaxAgeMonths,
    int CategoryId,
    string? CategoryName,
    int SellerId,
    string? StoreName,
    string? PrimaryImageUrl,
    IReadOnlyList<string> ImageUrls)
{
    public static ProductResponse From(ProductDto p, ImageUrlBuilder urls)
    {
        var images = p.ImageUrls.Select(u => urls.Absolute(u)!).ToList();
        return new ProductResponse(p.ProductId, p.ProductName, p.Description, p.Price, p.StockQuantity, p.Sku,
            p.IsActive, p.IsActive && p.StockQuantity > 0, p.MinAgeMonths, p.MaxAgeMonths, p.CategoryId,
            p.CategoryName, p.SellerId, p.StoreName, images.FirstOrDefault(), images);
    }
}

public sealed record ImageResponse(int ImageId, int ProductId, string ImageUrl, bool IsPrimary)
{
    public static ImageResponse From(ProductImageDto i, ImageUrlBuilder urls) =>
        new(i.ImageId, i.ProductId, urls.Absolute(i.ImageUrl)!, i.IsPrimary);
}

public sealed class CategoryRequest
{
    [Required, StringLength(100, MinimumLength = 2)] public string CategoryName { get; init; } = string.Empty;
    [StringLength(500)] public string? Description { get; init; }
    [Range(1, int.MaxValue)] public int? ParentCategoryId { get; init; }
}

public sealed record CategoryResponse(int CategoryId, string CategoryName, string? Description, int? ParentCategoryId, string? ParentCategoryName)
{
    public static CategoryResponse From(CategoryDto c) =>
        new(c.CategoryId, c.CategoryName, c.Description, c.ParentCategoryId, c.ParentCategoryName);
}

public sealed record MaterialResponse(int MaterialId, string MaterialName, string? Description);

public sealed record AgeGroupResponse(int AgeGroupId, string GroupName, int MinAgeMonths, int MaxAgeMonths);

public sealed class ProductMaterialItem
{
    [Range(1, int.MaxValue)] public int MaterialId { get; init; }
    [Range(0, 100)] public decimal Percentage { get; init; }
}

public sealed class ProductMaterialsRequest : IValidatableObject
{
    [Required] public List<ProductMaterialItem> Materials { get; init; } = new();

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (Materials.Select(m => m.MaterialId).Distinct().Count() != Materials.Count)
        {
            yield return new ValidationResult("Each material may appear only once.", new[] { nameof(Materials) });
        }

        if (Materials.Sum(m => m.Percentage) > 100)
        {
            yield return new ValidationResult("Material percentages cannot add up to more than 100.", new[] { nameof(Materials) });
        }
    }
}

public sealed record ProductMaterialResponse(int MaterialId, string MaterialName, decimal Percentage);

public sealed class ProductAgeGroupsRequest
{
    [Required] public List<int> AgeGroupIds { get; init; } = new();
}

public sealed class ProductSafetyRequest
{
    [Required] public bool? HasSmallParts { get; init; }
}

public sealed record ProductSafetyResponse(int ProductId, bool HasSmallParts)
{
    public const string SellerDeclaration = "seller-declaration";
    // Values must stay within the shared SafetyStatus vocabulary (Safe | Caution | Unsafe): Identity maps the
    // same column to an enum and cannot read anything else.
    public const string SmallParts = "Caution";
    public const string Clear = "Safe";
}

public sealed class CartItemRequest
{
    [Range(1, int.MaxValue)] public int ProductId { get; init; }
    [Range(1, 1000)] public int Quantity { get; init; } = 1;
}

public sealed class CartQuantityRequest
{
    [Range(1, 1000)] public int Quantity { get; init; }
}

public sealed record CartItemResponse(int ProductId, string ProductName, string? ImageUrl, decimal UnitPrice, int Quantity, int StockQuantity, decimal Subtotal);

public sealed record CartResponse(int CartId, int UserId, IReadOnlyList<CartItemResponse> Items, decimal TotalAmount, int TotalItems)
{
    public static CartResponse From(CartDto c, ImageUrlBuilder urls) => new(
        c.CartId, c.UserId,
        c.Items.Select(i => new CartItemResponse(i.ProductId, i.ProductName, urls.Absolute(i.ImageUrl), i.UnitPrice, i.Quantity, i.StockQuantity, i.Subtotal)).ToList(),
        c.TotalAmount, c.TotalItems);
}

public sealed class CheckoutRequest
{
    [Range(1, int.MaxValue)] public int AddressId { get; init; }
    [Required, StringLength(50)] public string PaymentMethod { get; init; } = string.Empty;
}

public sealed record OrderSummaryResponse(int OrderId, int AddressId, DateTime? OrderDate, decimal TotalAmount, string OrderStatus)
{
    public static OrderSummaryResponse From(OrderDto o) => new(o.OrderId, o.AddressId, o.OrderDate, o.TotalAmount, o.OrderStatus);
}

public sealed record ShipmentResponse(int ShipmentId, int SellerOrderId, string? TrackingNumber, string ShippingStatus, DateTime? ShippedAt, DateTime? DeliveredAt)
{
    public static ShipmentResponse From(ShipmentDto s) => new(s.ShipmentId, s.SellerOrderId, s.TrackingNumber, s.ShippingStatus, s.ShippedAt, s.DeliveredAt);
}

public sealed record OrderItemResponse(int ProductId, string ProductName, string? ImageUrl, int Quantity, decimal UnitPrice, decimal Subtotal);

public sealed record SellerOrderResponse(
    int SellerOrderId,
    int SellerId,
    string StoreName,
    decimal Subtotal,
    string Status,
    IReadOnlyList<OrderItemResponse> Items,
    IReadOnlyList<ShipmentResponse> Shipments);

public sealed record PaymentResponse(int PaymentId, int OrderId, decimal Amount, string PaymentMethod, string PaymentStatus, string? TransactionReference, DateTime? PaymentDate)
{
    public static PaymentResponse From(PaymentDto p) => new(p.PaymentId, p.OrderId, p.Amount, p.PaymentMethod, p.PaymentStatus, p.TransactionReference, p.PaymentDate);
}

public sealed record OrderDetailsResponse(
    int OrderId,
    int AddressId,
    DateTime? OrderDate,
    decimal TotalAmount,
    string OrderStatus,
    IReadOnlyList<SellerOrderResponse> SellerOrders,
    IReadOnlyList<PaymentResponse> Payments)
{
    public static OrderDetailsResponse From(OrderDetailsDto o, IEnumerable<PaymentDto> payments, ImageUrlBuilder urls) => new(
        o.OrderId, o.AddressId, o.OrderDate, o.TotalAmount, o.OrderStatus,
        o.SellerOrders.Select(so => new SellerOrderResponse(
            so.SellerOrderId, so.SellerId, so.StoreName, so.Subtotal, so.Status,
            so.Items.Select(i => new OrderItemResponse(i.ProductId, i.ProductName, urls.Absolute(i.ImageUrl), i.Quantity, i.UnitPrice, i.Subtotal)).ToList(),
            so.Shipments.Select(ShipmentResponse.From).ToList())).ToList(),
        payments.Select(PaymentResponse.From).ToList());
}

public sealed record SellerOrderSummaryResponse(
    int SellerOrderId,
    int OrderId,
    DateTime? OrderDate,
    decimal Subtotal,
    string Status,
    IReadOnlyList<OrderItemResponse> Items,
    IReadOnlyList<ShipmentResponse> Shipments)
{
    public static SellerOrderSummaryResponse From(SellerOrderSummaryDto s, ImageUrlBuilder urls) => new(
        s.SellerOrderId, s.OrderId, s.OrderDate, s.Subtotal, s.Status,
        s.Items.Select(i => new OrderItemResponse(i.ProductId, i.ProductName, urls.Absolute(i.ImageUrl), i.Quantity, i.UnitPrice, i.Subtotal)).ToList(),
        s.Shipments.Select(ShipmentResponse.From).ToList());
}

public sealed class PaymentStatusRequest
{
    [Required, StringLength(50)] public string PaymentStatus { get; init; } = string.Empty;
    [StringLength(255)] public string? TransactionReference { get; init; }
}

public sealed class ShipmentStatusRequest
{
    [Required, StringLength(50)] public string ShippingStatus { get; init; } = string.Empty;
}

public sealed record InventoryResponse(int ProductId, int SellerId, string ProductName, string? Sku, string? CategoryName, int StockQuantity, decimal Price, bool IsActive, bool IsLowStock)
{
    public static InventoryResponse From(InventoryDto i, int threshold) =>
        new(i.ProductId, i.SellerId, i.ProductName, i.Sku, i.CategoryName, i.StockQuantity, i.Price, i.IsActive, i.StockQuantity <= threshold);
}

public sealed class StockSetRequest
{
    [Range(0, int.MaxValue)] public int StockQuantity { get; init; }
}

public sealed class StockAdjustRequest : IValidatableObject
{
    [Range(-100_000, 100_000)] public int QuantityChange { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (QuantityChange == 0)
        {
            yield return new ValidationResult("quantityChange cannot be 0.", new[] { nameof(QuantityChange) });
        }
    }
}
