
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface IProductImageRepository
    {
        Task<List<ProductImage>> GetByProductIdAsync(int productId);
        Task AddAsync(ProductImage image);
        Task DeleteAsync(int imageId);
        Task SetPrimaryAsync(int imageId, int productId);
    }
}
