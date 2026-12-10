using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.DAL.Repositories
{
    public class ProductCatalogRepository : IProductCatalogRepository
    {
        private readonly LittleNestDbContext _context;

        public ProductCatalogRepository(LittleNestDbContext context)
        {
            _context = context;
        }

        public async Task<List<Material>> GetMaterialsAsync()
        {
            return await _context.Materials
                .AsNoTracking()
                .OrderBy(m => m.MaterialName)
                .ToListAsync();
        }

        public async Task<List<AgeGroup>> GetAgeGroupsAsync()
        {
            return await _context.AgeGroups
                .AsNoTracking()
                .OrderBy(a => a.MinAgeMonths)
                .ToListAsync();
        }

        public async Task<bool> UpdateProductMaterialsAsync(
            int productId,
            List<ProductMaterial> materials)
        {
            var product = await _context.Products
                .Include(p => p.ProductMaterials)
                .FirstOrDefaultAsync(p => p.ProductId == productId);

            if (product == null)
                return false;

            var materialIds = materials
                .Select(m => m.MaterialId)
                .Distinct()
                .ToList();

            var validCount = await _context.Materials
                .CountAsync(m => materialIds.Contains(m.MaterialId));

            if (validCount != materialIds.Count)
                return false;

            _context.ProductMaterials.RemoveRange(product.ProductMaterials);

            foreach (var item in materials)
            {
                product.ProductMaterials.Add(new ProductMaterial
                {
                    ProductId = productId,
                    MaterialId = item.MaterialId,
                    Percentage = item.Percentage
                });
            }

            await _context.SaveChangesAsync();
            return true;
        }

        public async Task<bool> UpdateProductAgeGroupsAsync(
            int productId,
            List<int> ageGroupIds)
        {
            var product = await _context.Products
                .Include(p => p.AgeGroups)
                .FirstOrDefaultAsync(p => p.ProductId == productId);

            if (product == null)
                return false;

            var ids = ageGroupIds.Distinct().ToList();

            var validCount = await _context.AgeGroups
                .CountAsync(a => ids.Contains(a.AgeGroupId));

            if (validCount != ids.Count)
                return false;

            product.AgeGroups.Clear();

            if (ids.Count > 0)
            {
                var groups = await _context.AgeGroups
                    .Where(a => ids.Contains(a.AgeGroupId))
                    .ToListAsync();

                foreach (var group in groups)
                    product.AgeGroups.Add(group);
            }

            await _context.SaveChangesAsync();
            return true;
        }


        public async Task<List<ProductMaterial>> GetProductMaterialsAsync(int productId)
        {
            return await _context.ProductMaterials
                .AsNoTracking()
                .Include(pm => pm.Material)
                .Where(pm => pm.ProductId == productId)
                .ToListAsync();
        }

        public async Task<List<int>> GetProductAgeGroupIdsAsync(int productId)
        {
            return await _context.Products
                .AsNoTracking()
                .Where(p => p.ProductId == productId)
                .SelectMany(p => p.AgeGroups.Select(ag => ag.AgeGroupId))
                .ToListAsync();
        }

    }
}