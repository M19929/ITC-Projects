
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Services
{
    public class InventoryService : IInventoryService
    {
        private readonly IInventoryRepository _inventoryRepository;

        public InventoryService(IInventoryRepository inventoryRepository)
        {
            _inventoryRepository = inventoryRepository;
        }

        public async Task<List<InventoryDto>> GetAllProductsStockAsync()
        {
            var products = await _inventoryRepository.GetAllProductsStockAsync();

            return products.Select(MapToDto).ToList();
        }

        public async Task<List<InventoryDto>> GetLowStockProductsAsync(int threshold)
        {
            if (threshold < 0)
                return new List<InventoryDto>();

            var products = await _inventoryRepository
                .GetLowStockProductsAsync(threshold);

            return products.Select(MapToDto).ToList();
        }

        public async Task<bool> UpdateStockQuantityAsync(UpdateStockDto dto)
        {
            if (dto == null ||
                dto.ProductId <= 0 ||
                dto.StockQuantity < 0)
            {
                return false;
            }

            return await _inventoryRepository.UpdateStockQuantityAsync(
                dto.ProductId,
                dto.StockQuantity);
        }

        public async Task<bool> AdjustStockQuantityAsync(
            int productId,
            int quantityChange)
        {
            if (productId <= 0 || quantityChange == 0)
                return false;

            return await _inventoryRepository.AdjustStockQuantityAsync(
                productId,
                quantityChange);
        }

        private static InventoryDto MapToDto(
            LittleNest.Commerce.DAL.Entities.Product product)
        {
            return new InventoryDto
            {
                ProductId = product.ProductId,
                SellerId = product.SellerId,
                ProductName = product.ProductName,
                Sku = product.Sku,
                CategoryName = product.Category?.CategoryName,
                StockQuantity = product.StockQuantity,
                Price = product.Price,
                IsActive = product.IsActive,
                IsLowStock = product.StockQuantity <= 5
            };
        }
    }
}
