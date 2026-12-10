using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.BLL.Dtos;

public class RegisterUserDto
{
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public string Password { get; set; } = string.Empty;
}

public class LoginDto
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}

public class AuthenticatedUserDto
{
    public int UserID { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public UserRole Role { get; set; }
}

public class UserProfileDto
{
    public int UserID { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public UserRole Role { get; set; }
    public DateTime? CreatedAt { get; set; }
}

public class UpdateUserProfileDto
{
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Phone { get; set; }
}

public class ChangePasswordDto
{
    public string CurrentPassword { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
}

public class ChildProfileDto
{
    public int ChildID { get; set; }
    public string ChildName { get; set; } = string.Empty;
    public DateTime DateOfBirth { get; set; }
    public Gender? Gender { get; set; }
    public string? Interests { get; set; }
}

public class ChildProfileWriteDto
{
    public string ChildName { get; set; } = string.Empty;
    public DateTime DateOfBirth { get; set; }
    public Gender Gender { get; set; }
    public string? Interests { get; set; }
}

public class AddressDto
{
    public int AddressID { get; set; }
    public string City { get; set; } = string.Empty;
    public string Street { get; set; } = string.Empty;
    public string BuildingNumber { get; set; } = string.Empty;
    public string? ApartmentNumber { get; set; }
    public string? PostalCode { get; set; }
    public bool IsUsedByOrder { get; set; }
}

public class AddressWriteDto
{
    public string City { get; set; } = string.Empty;
    public string Street { get; set; } = string.Empty;
    public string BuildingNumber { get; set; } = string.Empty;
    public string? ApartmentNumber { get; set; }
    public string? PostalCode { get; set; }
}

public class SellerStatusDto
{
    public int SellerID { get; set; }
    public string StoreName { get; set; } = string.Empty;
    public string? StoreDescription { get; set; }
    public ApprovalStatus ApprovalStatus { get; set; }
    public DateTime? CreatedAt { get; set; }
    public UserRole Role { get; set; }
}

public class SellerApplicationDto
{
    public string StoreName { get; set; } = string.Empty;
    public string? StoreDescription { get; set; }
}

public class SellerApplicationListItemDto
{
    public int SellerID { get; set; }
    public int UserID { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string StoreName { get; set; } = string.Empty;
    public string? StoreDescription { get; set; }
    public ApprovalStatus ApprovalStatus { get; set; }
    public UserRole Role { get; set; }
    public DateTime? CreatedAt { get; set; }
}

public class CartItemDto
{
    public int ProductID { get; set; }
    public string ProductName { get; set; } = string.Empty;
    public string? SKU { get; set; }
    public decimal UnitPrice { get; set; }
    public int Quantity { get; set; }
    public int StockQuantity { get; set; }
    public bool IsActive { get; set; }
    public decimal LineTotal => UnitPrice * Quantity;
    public bool IsAvailable => IsActive && StockQuantity > 0 && Quantity <= StockQuantity;
}

public class CartDto
{
    public int CartID { get; set; }
    public IReadOnlyList<CartItemDto> Items { get; set; } = Array.Empty<CartItemDto>();
    public decimal Total => Items.Sum(item => item.LineTotal);
}

public class WishlistItemDto
{
    public int ProductID { get; set; }
    public string ProductName { get; set; } = string.Empty;
    public string? SKU { get; set; }
    public decimal Price { get; set; }
    public int StockQuantity { get; set; }
    public bool IsActive { get; set; }
    public DateTime? AddedAt { get; set; }
    public bool IsAvailable => IsActive && StockQuantity > 0;
}

public class WishlistDto
{
    public int WishlistID { get; set; }
    public IReadOnlyList<WishlistItemDto> Items { get; set; } = Array.Empty<WishlistItemDto>();
}
