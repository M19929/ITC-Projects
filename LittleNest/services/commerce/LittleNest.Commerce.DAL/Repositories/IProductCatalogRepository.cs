
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface IProductCatalogRepository
    {
        Task<List<Material>> GetMaterialsAsync();

        Task<List<AgeGroup>> GetAgeGroupsAsync();

        Task<List<ProductMaterial>> GetProductMaterialsAsync(int productId);

        Task<List<int>> GetProductAgeGroupIdsAsync(int productId);

        Task<bool> UpdateProductMaterialsAsync(
            int productId,
            List<ProductMaterial> materials);

        Task<bool> UpdateProductAgeGroupsAsync(
            int productId,
            List<int> ageGroupIds);
    }
}
