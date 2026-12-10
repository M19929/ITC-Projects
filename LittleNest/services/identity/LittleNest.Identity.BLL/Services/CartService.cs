
using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Identity.BLL.Services;

public interface ICartService
{
    Task<ServiceResult<CartDto>> GetAsync(int userId, CancellationToken cancellationToken = default);
    Task<ServiceResult> AddItemAsync(int userId, int productId, int quantity, CancellationToken cancellationToken = default);
    Task<ServiceResult> UpdateQuantityAsync(int userId, int productId, int quantity, CancellationToken cancellationToken = default);
    Task<ServiceResult> RemoveItemAsync(int userId, int productId, CancellationToken cancellationToken = default);
}

public class CartService : ICartService
{
    private readonly AppDbContext _db;

    public CartService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<ServiceResult<CartDto>> GetAsync(int userId, CancellationToken cancellationToken = default)
    {
        var cart = await GetOrCreateAsync(userId, cancellationToken);
        if (cart == null)
        {
            return ServiceResult<CartDto>.NotFound("Account not found.");
        }

        var loaded = await _db.Carts.AsNoTracking()
            .Include(c => c.CartItems)
            .ThenInclude(i => i.Product)
            .FirstOrDefaultAsync(c => c.CartID == cart.CartID, cancellationToken);

        if (loaded == null)
        {
            return ServiceResult<CartDto>.Fail("Cart could not be loaded.");
        }

        return ServiceResult<CartDto>.Ok(Map(loaded));
    }

    public async Task<ServiceResult> AddItemAsync(int userId, int productId, int quantity, CancellationToken cancellationToken = default)
    {
        var quantityError = InputValidation.Quantity(quantity);
        if (quantityError != null)
        {
            return ServiceResult.Fail(quantityError);
        }

        var product = await _db.Products.FirstOrDefaultAsync(
            p => p.ProductID == productId,
            cancellationToken);

        var productError = ValidateAvailable(product, quantity);
        if (productError != null)
        {
            return ServiceResult.Fail(productError);
        }

        var cart = await GetOrCreateAsync(userId, cancellationToken);
        if (cart == null)
        {
            return ServiceResult.NotFound("Account not found.");
        }

        var item = await _db.CartItems.FirstOrDefaultAsync(
            i => i.CartID == cart.CartID && i.ProductID == productId,
            cancellationToken);

        if (item == null)
        {
            _db.CartItems.Add(new CartItem
            {
                CartID = cart.CartID,
                ProductID = productId,
                Quantity = quantity
            });
        }
        else
        {
            var combined = (long)item.Quantity + quantity;

            if (combined > product!.StockQuantity)
            {
                return ServiceResult.Fail($"Only {product.StockQuantity} are in stock.");
            }

            item.Quantity = (int)combined;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }

    public async Task<ServiceResult> UpdateQuantityAsync(int userId, int productId, int quantity, CancellationToken cancellationToken = default)
    {
        var quantityError = InputValidation.Quantity(quantity);
        if (quantityError != null)
        {
            return ServiceResult.Fail(quantityError);
        }

        var item = await _db.CartItems
            .Include(i => i.Product)
            .Include(i => i.Cart)
            .FirstOrDefaultAsync(
                i => i.Cart.UserID == userId && i.ProductID == productId,
                cancellationToken);

        if (item == null)
        {
            return ServiceResult.NotFound("That product is not in your cart.");
        }

        var productError = ValidateAvailable(item.Product, quantity);
        if (productError != null)
        {
            return ServiceResult.Fail(productError);
        }

        item.Quantity = quantity;

        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }

    public async Task<ServiceResult> RemoveItemAsync(int userId, int productId, CancellationToken cancellationToken = default)
    {
        var item = await _db.CartItems
            .Include(i => i.Cart)
            .FirstOrDefaultAsync(
                i => i.Cart.UserID == userId && i.ProductID == productId,
                cancellationToken);

        if (item == null)
        {
            return ServiceResult.NotFound("That product is not in your cart.");
        }

        _db.CartItems.Remove(item);
        await _db.SaveChangesAsync(cancellationToken);

        return ServiceResult.Ok();
    }

    private async Task<Cart?> GetOrCreateAsync(int userId, CancellationToken cancellationToken)
    {
        var existing = await _db.Carts.FirstOrDefaultAsync(
            c => c.UserID == userId,
            cancellationToken);

        if (existing != null)
        {
            return existing;
        }

        var userExists = await _db.Users.AnyAsync(
            u => u.UserID == userId,
            cancellationToken);

        if (!userExists)
        {
            return null;
        }

        var cart = new Cart
        {
            UserID = userId,
            CreatedAt = DateTime.UtcNow
        };

        _db.Carts.Add(cart);
        await _db.SaveChangesAsync(cancellationToken);

        return cart;
    }

    private static string? ValidateAvailable(Product? product, int quantity)
    {
        if (product == null)
        {
            return "Product not found.";
        }

        if (!product.IsActive || product.StockQuantity <= 0)
        {
            return "This product is not available.";
        }

        if (quantity > product.StockQuantity)
        {
            return $"Only {product.StockQuantity} are in stock.";
        }

        return null;
    }

    private static CartDto Map(Cart cart) => new()
    {
        CartID = cart.CartID,
        Items = cart.CartItems
            .OrderBy(i => i.Product.ProductName)
            .Select(i => new CartItemDto
            {
                ProductID = i.ProductID,
                ProductName = i.Product.ProductName,
                SKU = i.Product.SKU,
                UnitPrice = i.Product.Price,
                Quantity = i.Quantity,
                StockQuantity = i.Product.StockQuantity,
                IsActive = i.Product.IsActive
            })
            .ToList()
    };
}
