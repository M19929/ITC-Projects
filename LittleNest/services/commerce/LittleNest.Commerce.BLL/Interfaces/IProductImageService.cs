
using LittleNest.Commerce.BLL.DTOs;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface IProductImageService
    {
        Task<List<ProductImageDto>> GetProductImagesAsync(int productId);

        Task<bool> AddImageAsync(
            int productId,
            string imageUrl,
            bool isPrimary);

        Task<bool> DeleteImageAsync(int imageId);

        Task<bool> SetPrimaryImageAsync(
            int imageId,
            int productId);
    }
}
