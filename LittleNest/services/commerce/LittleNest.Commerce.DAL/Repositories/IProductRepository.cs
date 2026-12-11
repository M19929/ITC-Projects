
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface IProductRepository
    {
        Task<List<Product>> GetAllAsync();

        Task<Product?> GetByIdAsync(int id);

        Task AddAsync(Product product);

        Task UpdateAsync(Product product);

        /// <summary>Atomic compare-and-set of the stock. False if the product is gone or its stock changed.</summary>
        Task<bool> TrySetStockAsync(int productId, int expectedQuantity, int newQuantity);

        Task<bool> DeactivateAsync(int id);

        Task<bool> SkuExistsAsync(string sku, int? exceptProductId);
        Task<List<Product>> SearchAsync(
        string? keyword,
        int? categoryId,
        decimal? minPrice,
        decimal? maxPrice,
        int? ageMonths,
        int? materialId,
        bool inStockOnly);
    }
}
