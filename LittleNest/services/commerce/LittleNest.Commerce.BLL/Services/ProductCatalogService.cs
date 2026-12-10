
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Entities;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Services
{
    public class ProductCatalogService : IProductCatalogService
    {
        private readonly IProductCatalogRepository _repository;

        public ProductCatalogService(IProductCatalogRepository repository)
        {
            _repository = repository;
        }

        public Task<List<Material>> GetMaterialsAsync()
        {
            return _repository.GetMaterialsAsync();
        }

        public Task<List<AgeGroup>> GetAgeGroupsAsync()
        {
            return _repository.GetAgeGroupsAsync();
        }

        public async Task<List<ProductMaterialDto>> GetProductMaterialsAsync(
            int productId)
        {
            if (productId <= 0)
                return new List<ProductMaterialDto>();

            var materials =
                await _repository.GetProductMaterialsAsync(productId);

            if (materials == null)
                return new List<ProductMaterialDto>();

            return materials.Select(pm => new ProductMaterialDto
            {
                MaterialId = pm.MaterialId,
                MaterialName = pm.Material?.MaterialName ?? string.Empty,
                Percentage = pm.Percentage
            }).ToList();
        }

        public async Task<List<int>> GetProductAgeGroupIdsAsync(int productId)
        {
            if (productId <= 0)
                return new List<int>();

            return await _repository.GetProductAgeGroupIdsAsync(productId);
        }

        public async Task<bool> UpdateProductMaterialsAsync(
            int productId,
            List<ProductMaterialDto> materials)
        {
            if (productId <= 0 || materials == null)
                return false;

            if (materials.Any(m =>
                m == null ||
                m.MaterialId <= 0 ||
                m.Percentage < 0 ||
                m.Percentage > 100))
                return false;

            if (materials.Select(m => m.MaterialId).Distinct().Count()
                != materials.Count)
                return false;

            var entities = materials.Select(m => new ProductMaterial
            {
                ProductId = productId,
                MaterialId = m.MaterialId,
                Percentage = m.Percentage
            }).ToList();

            return await _repository.UpdateProductMaterialsAsync(
                productId,
                entities
            );
        }

        public async Task<bool> UpdateProductAgeGroupsAsync(
            int productId,
            List<int> ageGroupIds)
        {
            if (productId <= 0 || ageGroupIds == null)
                return false;

            if (ageGroupIds.Any(id => id <= 0))
                return false;

            if (ageGroupIds.Distinct().Count() != ageGroupIds.Count)
                return false;

            return await _repository.UpdateProductAgeGroupsAsync(
                productId,
                ageGroupIds
            );
        }
    }
}
