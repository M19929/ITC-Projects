using System.ComponentModel.DataAnnotations;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.Web.Api;

// ---------------------------------------------------------------------------------------------
// Request/response contracts of the Identity API (/api/v1). JSON is camelCase, enums are strings,
// dates are ISO 8601 UTC ("2026-12-09T21:30:00.000Z"), dates of birth are "yyyy-MM-dd".
// Validation limits match the database columns.
// ---------------------------------------------------------------------------------------------

public sealed class RegisterRequest
{
    [Required, StringLength(150)] public string FullName { get; init; } = string.Empty;
    [Required, EmailAddress, StringLength(150)] public string Email { get; init; } = string.Empty;
    [StringLength(20)] public string? Phone { get; init; }
    [Required, StringLength(128, MinimumLength = 8)] public string Password { get; init; } = string.Empty;
}

public sealed class LoginRequest
{
    [Required] public string Email { get; init; } = string.Empty;
    [Required] public string Password { get; init; } = string.Empty;
}

public sealed record SellerSummary(int SellerId, string StoreName, ApprovalStatus ApprovalStatus);

public sealed record UserResponse(
    int UserId,
    string FullName,
    string Email,
    string? Phone,
    UserRole Role,
    DateTime? CreatedAt,
    SellerSummary? Seller);

public sealed record AuthResponse(string AccessToken, string TokenType, DateTime ExpiresAt, int ExpiresIn, UserResponse User);

public sealed class UpdateProfileRequest
{
    [Required, StringLength(150)] public string FullName { get; init; } = string.Empty;
    [Required, EmailAddress, StringLength(150)] public string Email { get; init; } = string.Empty;
    [StringLength(20)] public string? Phone { get; init; }
}

public sealed class ChangePasswordRequest
{
    [Required] public string CurrentPassword { get; init; } = string.Empty;
    [Required, StringLength(128, MinimumLength = 8)] public string NewPassword { get; init; } = string.Empty;
}

public sealed class AddressRequest
{
    [Required, StringLength(100)] public string City { get; init; } = string.Empty;
    [Required, StringLength(150)] public string Street { get; init; } = string.Empty;
    [Required, StringLength(20)] public string BuildingNumber { get; init; } = string.Empty;
    [StringLength(20)] public string? ApartmentNumber { get; init; }
    [StringLength(20)] public string? PostalCode { get; init; }

    public AddressWriteDto ToDto() => new()
    {
        City = City,
        Street = Street,
        BuildingNumber = BuildingNumber,
        ApartmentNumber = ApartmentNumber,
        PostalCode = PostalCode
    };
}

public sealed record AddressResponse(
    int AddressId,
    string City,
    string Street,
    string BuildingNumber,
    string? ApartmentNumber,
    string? PostalCode,
    bool IsUsedByOrder)
{
    public static AddressResponse From(AddressDto a) =>
        new(a.AddressID, a.City, a.Street, a.BuildingNumber, a.ApartmentNumber, a.PostalCode, a.IsUsedByOrder);
}

/// <summary>Address as returned to other services (includes the owner).</summary>
public sealed record InternalAddressResponse(
    int AddressId,
    int UserId,
    string City,
    string Street,
    string BuildingNumber,
    string? ApartmentNumber,
    string? PostalCode);

public sealed class ChildRequest
{
    [Required, StringLength(100)] public string ChildName { get; init; } = string.Empty;
    [Required] public DateOnly? DateOfBirth { get; init; }
    [Required] public Gender? Gender { get; init; }
    [StringLength(500)] public string? Interests { get; init; }

    public ChildProfileWriteDto ToDto() => new()
    {
        ChildName = ChildName,
        DateOfBirth = DateOfBirth!.Value.ToDateTime(TimeOnly.MinValue),
        Gender = Gender!.Value,
        Interests = Interests
    };
}

public sealed record ChildResponse(int ChildId, string ChildName, DateOnly DateOfBirth, int AgeMonths, Gender? Gender, string? Interests)
{
    public static ChildResponse From(ChildProfileDto c)
    {
        var dob = DateOnly.FromDateTime(c.DateOfBirth);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var months = (today.Year - dob.Year) * 12 + today.Month - dob.Month - (today.Day < dob.Day ? 1 : 0);
        return new ChildResponse(c.ChildID, c.ChildName, dob, Math.Max(0, months), c.Gender, c.Interests);
    }
}

public sealed class SellerApplicationRequest
{
    [Required, StringLength(150)] public string StoreName { get; init; } = string.Empty;
    [StringLength(1000)] public string? StoreDescription { get; init; }

    public SellerApplicationDto ToDto() => new() { StoreName = StoreName, StoreDescription = StoreDescription };
}

public sealed record SellerResponse(int SellerId, string StoreName, string? StoreDescription, ApprovalStatus ApprovalStatus, UserRole Role, DateTime? CreatedAt)
{
    public static SellerResponse From(SellerStatusDto s) =>
        new(s.SellerID, s.StoreName, s.StoreDescription, s.ApprovalStatus, s.Role, s.CreatedAt);
}

public sealed record SellerApplicationResponse(
    int SellerId,
    int UserId,
    string FullName,
    string Email,
    string StoreName,
    string? StoreDescription,
    ApprovalStatus ApprovalStatus,
    UserRole Role,
    DateTime? CreatedAt)
{
    public static SellerApplicationResponse From(SellerApplicationListItemDto s) =>
        new(s.SellerID, s.UserID, s.FullName, s.Email, s.StoreName, s.StoreDescription, s.ApprovalStatus, s.Role, s.CreatedAt);
}

/// <summary>Seller lookup for other services (Commerce checks this live before seller writes).</summary>
public sealed record InternalSellerResponse(int UserId, UserRole Role, int? SellerId, ApprovalStatus? ApprovalStatus, bool IsApprovedSeller);

public sealed class WishlistAddRequest
{
    [Range(1, int.MaxValue)] public int ProductId { get; init; }
}

public sealed class MoveToCartRequest
{
    [Range(1, 1000)] public int Quantity { get; init; } = 1;
}

public sealed record WishlistItemResponse(
    int ProductId,
    string ProductName,
    string? Sku,
    decimal Price,
    int StockQuantity,
    bool IsActive,
    bool IsAvailable,
    DateTime? AddedAt);

public sealed record WishlistResponse(int WishlistId, IReadOnlyList<WishlistItemResponse> Items, int TotalItems)
{
    public static WishlistResponse From(WishlistDto w)
    {
        var items = w.Items.Select(i => new WishlistItemResponse(
            i.ProductID, i.ProductName, i.SKU, i.Price, i.StockQuantity, i.IsActive, i.IsAvailable, i.AddedAt)).ToList();
        return new WishlistResponse(w.WishlistID, items, items.Count);
    }
}
