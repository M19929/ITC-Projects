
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
            // A product loaded by this context is tracked: saving writes only the columns that changed, so an
            // edit of the name or price does not write back a StockQuantity that orders changed meanwhile.
            // Update() would mark every column as modified.
            if (_context.Entry(product).State == EntityState.Detached)
            {
                _context.Products.Update(product);
            }

            await _context.SaveChangesAsync();
        }

        public async Task<bool> TrySetStockAsync(int productId, int expectedQuantity, int newQuantity)
        {
            var updated = await _context.Products
                .Where(p => p.ProductId == productId && p.StockQuantity == expectedQuantity)
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.StockQuantity, newQuantity));

            // ExecuteUpdate bypasses the change tracker: refresh a product this request already loaded, so the
            // response (and a later SaveChanges) sees the stock now in the database instead of the old value.
            var tracked = _context.Products.Local.FirstOrDefault(p => p.ProductId == productId);
            if (tracked != null)
            {
                var current = updated == 1
                    ? newQuantity
                    : await _context.Products.AsNoTracking()
                        .Where(p => p.ProductId == productId)
                        .Select(p => p.StockQuantity)
                        .FirstOrDefaultAsync();
                var property = _context.Entry(tracked).Property(p => p.StockQuantity);
                property.CurrentValue = current;
                property.OriginalValue = current;
            }

            return updated == 1;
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
