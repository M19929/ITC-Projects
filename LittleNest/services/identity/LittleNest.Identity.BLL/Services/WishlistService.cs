
using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Identity.BLL.Services;

public interface IWishlistService
{
    Task<ServiceResult<WishlistDto>> GetAsync(int userId, CancellationToken cancellationToken = default);
    Task<ServiceResult> AddItemAsync(int userId, int productId, CancellationToken cancellationToken = default);
    Task<ServiceResult> RemoveItemAsync(int userId, int productId, CancellationToken cancellationToken = default);
}

public class WishlistService : IWishlistService
{
    private readonly AppDbContext _db;

    public WishlistService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<ServiceResult<WishlistDto>> GetAsync(int userId, CancellationToken cancellationToken = default)
    {
        var wishlist = await GetOrCreateAsync(userId, cancellationToken);

        if (wishlist == null)
        {
            return ServiceResult<WishlistDto>.NotFound("Account not found.");
        }

        var loaded = await _db.Wishlists.AsNoTracking()
            .Include(w => w.WishlistItems)
            .ThenInclude(i => i.Product)
            .FirstOrDefaultAsync(w => w.WishlistID == wishlist.WishlistID, cancellationToken);

        if (loaded == null)
        {
            return ServiceResult<WishlistDto>.Fail("Wishlist could not be loaded.");
        }

        return ServiceResult<WishlistDto>.Ok(new WishlistDto
        {
            WishlistID = loaded.WishlistID,
            Items = loaded.WishlistItems
                .OrderByDescending(i => i.AddedAt)
                .Select(i => new WishlistItemDto
                {
                    ProductID = i.ProductID,
                    ProductName = i.Product.ProductName,
                    SKU = i.Product.SKU,
                    Price = i.Product.Price,
                    StockQuantity = i.Product.StockQuantity,
                    IsActive = i.Product.IsActive,
                    AddedAt = i.AddedAt
                })
                .ToList()
        });
    }

    public async Task<ServiceResult> AddItemAsync(int userId, int productId, CancellationToken cancellationToken = default)
    {
        var product = await _db.Products.AsNoTracking()
            .FirstOrDefaultAsync(p => p.ProductID == productId, cancellationToken);

        if (product == null)
        {
            return ServiceResult.NotFound("Product not found.");
        }

        if (!product.IsActive || product.StockQuantity <= 0)
        {
            return ServiceResult.Fail("This product is not available.");
        }

        var wishlist = await GetOrCreateAsync(userId, cancellationToken);

        if (wishlist == null)
        {
            return ServiceResult.NotFound("Account not found.");
        }

        var exists = await _db.WishlistItems.AnyAsync(
            i => i.WishlistID == wishlist.WishlistID && i.ProductID == productId,
            cancellationToken);

        if (exists)
        {
            return ServiceResult.Ok();
        }

        _db.WishlistItems.Add(new WishlistItem
        {
            WishlistID = wishlist.WishlistID,
            ProductID = productId,
            AddedAt = DateTime.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return ServiceResult.Ok();
    }

    public async Task<ServiceResult> RemoveItemAsync(int userId, int productId, CancellationToken cancellationToken = default)
    {
        var item = await _db.WishlistItems
            .Include(i => i.Wishlist)
            .FirstOrDefaultAsync(
                i => i.Wishlist.UserID == userId && i.ProductID == productId,
                cancellationToken);

        if (item == null)
        {
            return ServiceResult.NotFound("That product is not in your wishlist.");
        }

        _db.WishlistItems.Remove(item);
        await _db.SaveChangesAsync(cancellationToken);

        return ServiceResult.Ok();
    }

    private async Task<Wishlist?> GetOrCreateAsync(int userId, CancellationToken cancellationToken)
    {
        var existing = await _db.Wishlists.FirstOrDefaultAsync(
            w => w.UserID == userId,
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

        var wishlist = new Wishlist
        {
            UserID = userId,
            CreatedAt = DateTime.UtcNow
        };

        _db.Wishlists.Add(wishlist);
        await _db.SaveChangesAsync(cancellationToken);

        return wishlist;
    }
}
