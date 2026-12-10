
using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.DAL.Repositories
{
    public class CategoryRepository : ICategoryRepository
    {
        private readonly LittleNestDbContext _context;

        public CategoryRepository(LittleNestDbContext context)
        {
            _context = context;
        }

        // Get all categories
        public async Task<List<Category>> GetAllAsync()
        {
            return await _context.Categories
                .AsNoTracking()
                .OrderBy(c => c.CategoryName)
                .ToListAsync();
        }

        // Get category by ID
        public async Task<Category?> GetByIdAsync(int id)
        {
            return await _context.Categories
                .FirstOrDefaultAsync(c => c.CategoryId == id);
        }

        // Add new category
        public async Task<bool> AddAsync(Category category)
        {
            if (category == null ||
                string.IsNullOrWhiteSpace(category.CategoryName))
            {
                return false;
            }

            if (category.ParentCategoryId.HasValue)
            {
                bool parentExists = await _context.Categories
                    .AnyAsync(c => c.CategoryId == category.ParentCategoryId.Value);

                if (!parentExists)
                    return false;
            }

            await _context.Categories.AddAsync(category);
            await _context.SaveChangesAsync();

            return true;
        }

        // Update existing category
        public async Task<bool> UpdateAsync(Category category)
        {
            if (category == null ||
                category.CategoryId <= 0 ||
                string.IsNullOrWhiteSpace(category.CategoryName))
            {
                return false;
            }

            var existingCategory = await _context.Categories
                .FirstOrDefaultAsync(c => c.CategoryId == category.CategoryId);

            if (existingCategory == null)
                return false;

            if (category.ParentCategoryId == category.CategoryId)
                return false;

            if (category.ParentCategoryId.HasValue)
            {
                bool parentExists = await _context.Categories
                    .AnyAsync(c => c.CategoryId == category.ParentCategoryId.Value);

                if (!parentExists)
                    return false;
            }

            existingCategory.CategoryName = category.CategoryName;
            existingCategory.Description = category.Description;
            existingCategory.ParentCategoryId = category.ParentCategoryId;

            await _context.SaveChangesAsync();

            return true;
        }

        // Delete category if it has no products or child categories
        public async Task<bool> DeleteAsync(int id)
        {
            if (id <= 0)
                return false;

            var category = await _context.Categories
                .FirstOrDefaultAsync(c => c.CategoryId == id);

            if (category == null)
                return false;

            bool hasProducts = await _context.Products
                .AnyAsync(p => p.CategoryId == id);

            bool hasChildCategories = await _context.Categories
                .AnyAsync(c => c.ParentCategoryId == id);

            if (hasProducts || hasChildCategories)
                return false;

            _context.Categories.Remove(category);

            await _context.SaveChangesAsync();

            return true;
        }
    }
}
