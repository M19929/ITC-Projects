
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface IProductCatalogService
    {
        Task<List<Material>> GetMaterialsAsync();

        Task<List<AgeGroup>> GetAgeGroupsAsync();

        Task<List<ProductMaterialDto>> GetProductMaterialsAsync(int productId);

        Task<List<int>> GetProductAgeGroupIdsAsync(int productId);

        Task<bool> UpdateProductMaterialsAsync(
            int productId,
            List<ProductMaterialDto> materials);

        Task<bool> UpdateProductAgeGroupsAsync(
            int productId,
            List<int> ageGroupIds);
    }
}
