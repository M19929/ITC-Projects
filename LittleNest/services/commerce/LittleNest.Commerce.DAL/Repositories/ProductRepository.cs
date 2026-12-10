
using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.DAL.Repositories
{
    public class ProductRepository : IProductRepository
    {
        private readonly LittleNestDbContext _context;

        public ProductRepository(LittleNestDbContext context)
        {
            _context = context;
        }

        // Get all products
        public async Task<List<Product>> GetAllAsync()
        {
            return await _context.Products
                .Include(p => p.Category)
                .Include(p => p.Seller)
                .Include(p => p.ProductImages)
                .ToListAsync();
        }

        // Get product by ID
        public async Task<Product?> GetByIdAsync(int id)
        {
            return await _context.Products
                .Include(p => p.Category)
                .Include(p => p.Seller)
                .Include(p => p.ProductImages)
                .FirstOrDefaultAsync(p => p.ProductId == id);
        }

        // Add product
        public async Task AddAsync(Product product)
        {
            await _context.Products.AddAsync(product);
            await _context.SaveChangesAsync();
        }

        // Update product
        public async Task UpdateAsync(Product product)
        {
            _context.Products.Update(product);
            await _context.SaveChangesAsync();
        }

        // Soft delete product
        public async Task<bool> DeactivateAsync(int id)
        {
            var product = await _context.Products
                .FirstOrDefaultAsync(p => p.ProductId == id);

            if (product == null)
                return false;

            product.IsActive = false;

            await _context.SaveChangesAsync();
            return true;
        }
        public async Task<bool> SkuExistsAsync(string sku, int? exceptProductId)
        {
            var normalized = sku.Trim();
            return await _context.Products.AnyAsync(p =>
                p.Sku == normalized &&
                (exceptProductId == null || p.ProductId != exceptProductId.Value));
        }

        public async Task<List<Product>> SearchAsync(
    string? keyword,
    int? categoryId,
    decimal? minPrice,
    decimal? maxPrice,
    int? ageMonths,
    int? materialId,
    bool inStockOnly)
        {
            var query = _context.Products
                .AsNoTracking()
                .Include(p => p.Category)
                .Include(p => p.Seller)
                .Include(p => p.ProductImages)
                .Include(p => p.ProductMaterials)
                    .ThenInclude(pm => pm.Material)
                .AsQueryable();

            query = query.Where(p => p.IsActive);

            if (!string.IsNullOrWhiteSpace(keyword))
            {
                var term = keyword.Trim();

                query = query.Where(p =>
                    p.ProductName.Contains(term) ||
                    (p.Description != null && p.Description.Contains(term)));
            }

            if (categoryId.HasValue && categoryId.Value > 0)
                query = query.Where(p => p.CategoryId == categoryId.Value);

            if (minPrice.HasValue)
                query = query.Where(p => p.Price >= minPrice.Value);

            if (maxPrice.HasValue)
                query = query.Where(p => p.Price <= maxPrice.Value);

            if (ageMonths.HasValue)
            {
                var age = ageMonths.Value;

                query = query.Where(p =>
                    (!p.MinAgeMonths.HasValue || p.MinAgeMonths.Value <= age) &&
                    (!p.MaxAgeMonths.HasValue || p.MaxAgeMonths.Value >= age));
            }

            if (materialId.HasValue && materialId.Value > 0)
            {
                query = query.Where(p =>
                    p.ProductMaterials.Any(pm =>
                        pm.MaterialId == materialId.Value));
            }

            if (inStockOnly)
                query = query.Where(p => p.StockQuantity > 0);

            return await query
                .OrderBy(p => p.ProductName)
                .ToListAsync();
        }
    }
}
