
using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.DAL.Repositories
{
    public class InventoryRepository : IInventoryRepository
    {
        private readonly LittleNestDbContext _context;

        public InventoryRepository(LittleNestDbContext context)
        {
            _context = context;
        }

        // Get all products with their stock quantities
        public async Task<List<Product>> GetAllProductsStockAsync()
        {
            return await _context.Products
                .AsNoTracking()
                .Include(p => p.Category)
                .OrderBy(p => p.ProductName)
                .ToListAsync();
        }

        // Get products with stock below the specified threshold
        public async Task<List<Product>> GetLowStockProductsAsync(int threshold)
        {
            if (threshold < 0)
                return new List<Product>();

            return await _context.Products
                .AsNoTracking()
                .Include(p => p.Category)
                .Where(p => p.StockQuantity <= threshold)
                .OrderBy(p => p.StockQuantity)
                .ToListAsync();
        }

        // Set an exact stock quantity
        public async Task<bool> UpdateStockQuantityAsync(
            int productId,
            int quantity)
        {
            if (productId <= 0 || quantity < 0)
                return false;

            var product = await _context.Products
                .FirstOrDefaultAsync(p => p.ProductId == productId);

            if (product == null)
                return false;

            product.StockQuantity = quantity;

            await _context.SaveChangesAsync();

            return true;
        }

        // Increase or decrease stock by a specific amount
        public async Task<bool> AdjustStockQuantityAsync(
            int productId,
            int quantityChange)
        {
            if (productId <= 0 || quantityChange == 0)
                return false;

            var product = await _context.Products
                .FirstOrDefaultAsync(p => p.ProductId == productId);

            if (product == null)
                return false;

            int newQuantity = product.StockQuantity + quantityChange;

            if (newQuantity < 0)
                return false;

            product.StockQuantity = newQuantity;

            await _context.SaveChangesAsync();

            return true;
        }
    }
}
