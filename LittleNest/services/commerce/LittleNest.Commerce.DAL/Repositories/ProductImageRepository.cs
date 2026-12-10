
using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.DAL.Repositories
{
    public class ProductImageRepository : IProductImageRepository
    {
        private readonly LittleNestDbContext _context;

        public ProductImageRepository(LittleNestDbContext context)
        {
            _context = context;
        }

        public async Task<List<ProductImage>> GetByProductIdAsync(int productId)
        {
            return await _context.ProductImages
                .AsNoTracking()
                .Where(i => i.ProductId == productId)
                .OrderByDescending(i => i.IsPrimary)
                .ThenBy(i => i.ImageId)
                .ToListAsync();
        }

        public async Task AddAsync(ProductImage image)
        {
            await _context.ProductImages.AddAsync(image);
            await _context.SaveChangesAsync();
        }

        public async Task DeleteAsync(int imageId)
        {
            var image = await _context.ProductImages
                .FirstOrDefaultAsync(i => i.ImageId == imageId);

            if (image == null)
                return;

            _context.ProductImages.Remove(image);
            await _context.SaveChangesAsync();
        }

        public async Task SetPrimaryAsync(int imageId, int productId)
        {
            var images = await _context.ProductImages
                .Where(i => i.ProductId == productId)
                .ToListAsync();

            foreach (var image in images)
            {
                image.IsPrimary = image.ImageId == imageId;
            }

            await _context.SaveChangesAsync();
        }
    }
}
