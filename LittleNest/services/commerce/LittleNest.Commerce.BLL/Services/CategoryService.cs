
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Entities;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Services
{
    public class CategoryService : ICategoryService
    {
        private readonly ICategoryRepository _categoryRepository;

        public CategoryService(ICategoryRepository categoryRepository)
        {
            _categoryRepository = categoryRepository;
        }

        public async Task<List<CategoryDto>> GetAllCategoriesAsync()
        {
            var categories = await _categoryRepository.GetAllAsync();

            return categories.Select(c => MapToDto(
                c,
                categories.FirstOrDefault(p =>
                    p.CategoryId == c.ParentCategoryId)?.CategoryName
            )).ToList();
        }

        public async Task<CategoryDto?> GetCategoryByIdAsync(int id)
        {
            if (id <= 0)
                return null;

            var category = await _categoryRepository.GetByIdAsync(id);

            if (category == null)
                return null;

            string? parentName = null;

            if (category.ParentCategoryId.HasValue)
            {
                var parent = await _categoryRepository.GetByIdAsync(
                    category.ParentCategoryId.Value);

                parentName = parent?.CategoryName;
            }

            return MapToDto(category, parentName);
        }

        public async Task<bool> AddCategoryAsync(CreateCategoryDto dto)
        {
            if (dto == null ||
                string.IsNullOrWhiteSpace(dto.CategoryName))
            {
                return false;
            }

            if (dto.ParentCategoryId.HasValue)
            {
                var parent = await _categoryRepository.GetByIdAsync(
                    dto.ParentCategoryId.Value);

                if (parent == null)
                    return false;
            }

            var category = new Category
            {
                CategoryName = dto.CategoryName.Trim(),
                Description = dto.Description?.Trim(),
                ParentCategoryId = dto.ParentCategoryId
            };

            return await _categoryRepository.AddAsync(category);
        }

        public async Task<bool> UpdateCategoryAsync(UpdateCategoryDto dto)
        {
            if (dto == null ||
                dto.CategoryId <= 0 ||
                string.IsNullOrWhiteSpace(dto.CategoryName))
            {
                return false;
            }

            var existing = await _categoryRepository.GetByIdAsync(
                dto.CategoryId);

            if (existing == null)
                return false;

            if (dto.ParentCategoryId == dto.CategoryId)
                return false;

            if (dto.ParentCategoryId.HasValue)
            {
                var categories = await _categoryRepository.GetAllAsync();

                var parent = categories.FirstOrDefault(c =>
                    c.CategoryId == dto.ParentCategoryId.Value);

                if (parent == null)
                    return false;

                // Prevent circular category relationships
                var categoryLookup = categories.ToDictionary(
                    c => c.CategoryId);

                int? currentParentId = parent.CategoryId;

                while (currentParentId.HasValue)
                {
                    if (currentParentId.Value == dto.CategoryId)
                        return false;

                    if (!categoryLookup.TryGetValue(
                        currentParentId.Value, out var current))
                    {
                        break;
                    }

                    currentParentId = current.ParentCategoryId;
                }
            }

            var categoryToUpdate = new Category
            {
                CategoryId = dto.CategoryId,
                CategoryName = dto.CategoryName.Trim(),
                Description = dto.Description?.Trim(),
                ParentCategoryId = dto.ParentCategoryId
            };

            return await _categoryRepository.UpdateAsync(categoryToUpdate);
        }

        public async Task<bool> DeleteCategoryAsync(int id)
        {
            if (id <= 0)
                return false;

            return await _categoryRepository.DeleteAsync(id);
        }

        private static CategoryDto MapToDto(
            Category category,
            string? parentCategoryName)
        {
            return new CategoryDto
            {
                CategoryId = category.CategoryId,
                CategoryName = category.CategoryName,
                Description = category.Description,
                ParentCategoryId = category.ParentCategoryId,
                ParentCategoryName = parentCategoryName
            };
        }
    }
}
