
using LittleNest.Commerce.BLL.DTOs;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface IProductService
    {
        Task<List<ProductDto>> GetAllProductsAsync();

        Task<ProductDto?> GetProductByIdAsync(int id);

        Task<int?> AddProductAsync(CreateProductDto productDto);
        Task<bool> SkuExistsAsync(string sku, int? exceptProductId = null);

        Task<bool> UpdateProductAsync(UpdateProductDto productDto);

        /// <summary>Sets the stock only if it is still <paramref name="expectedQuantity"/> (atomic). False if it changed.</summary>
        Task<bool> TrySetStockAsync(int productId, int expectedQuantity, int newQuantity);

        Task<bool> DeactivateProductAsync(int id);
        Task<List<ProductDto>> SearchProductsAsync(ProductSearchDto search);
    }
}
