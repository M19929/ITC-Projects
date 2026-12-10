
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface IInventoryRepository
    {
        Task<List<Product>> GetAllProductsStockAsync();

        Task<List<Product>> GetLowStockProductsAsync(int threshold);

        Task<bool> UpdateStockQuantityAsync(int productId, int quantity);

        Task<bool> AdjustStockQuantityAsync(int productId, int quantityChange);
    }
}
