
using LittleNest.Commerce.BLL.DTOs;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface ICategoryService
    {
        Task<List<CategoryDto>> GetAllCategoriesAsync();

        Task<CategoryDto?> GetCategoryByIdAsync(int id);

        Task<bool> AddCategoryAsync(CreateCategoryDto dto);

        Task<bool> UpdateCategoryAsync(UpdateCategoryDto dto);

        Task<bool> DeleteCategoryAsync(int id);
    }
}
