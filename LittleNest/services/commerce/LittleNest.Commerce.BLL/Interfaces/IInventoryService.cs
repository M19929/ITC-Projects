
using LittleNest.Commerce.BLL.DTOs;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface IInventoryService
    {
        Task<List<InventoryDto>> GetAllProductsStockAsync();

        Task<List<InventoryDto>> GetLowStockProductsAsync(int threshold);

        Task<bool> UpdateStockQuantityAsync(UpdateStockDto dto);

        Task<bool> AdjustStockQuantityAsync(int productId, int quantityChange);
    }
}
