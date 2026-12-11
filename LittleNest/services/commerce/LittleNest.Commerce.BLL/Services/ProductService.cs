
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Entities;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Services
{
    public class ProductService : IProductService
    {
        private readonly IProductRepository _productRepository;

        public ProductService(IProductRepository productRepository)
        {
            _productRepository = productRepository;
        }

        // Get all products
        public async Task<List<ProductDto>> GetAllProductsAsync()
        {
            var products = await _productRepository.GetAllAsync();

            return products.Select(p => MapToDto(p)).ToList();
        }

        // Get product by ID
        public async Task<ProductDto?> GetProductByIdAsync(int id)
        {
            if (id <= 0)
                return null;

            var product = await _productRepository.GetByIdAsync(id);

            return product == null ? null : MapToDto(product);
        }

        // Add product
        public Task<bool> SkuExistsAsync(string sku, int? exceptProductId = null) =>
            _productRepository.SkuExistsAsync(sku, exceptProductId);

        public async Task<int?> AddProductAsync(CreateProductDto productDto)
        {
            if (productDto == null ||
                string.IsNullOrWhiteSpace(productDto.ProductName) ||
                productDto.Price <= 0 ||
                productDto.StockQuantity < 0 ||
                productDto.CategoryId <= 0 ||
                productDto.SellerId <= 0 ||
                string.IsNullOrWhiteSpace(productDto.Sku) ||
                !IsValidAgeRange(
                    productDto.MinAgeMonths,
                    productDto.MaxAgeMonths))
            {
                return null;
            }
            if (await _productRepository.SkuExistsAsync(productDto.Sku, null))
                return null;

            var product = new Product
            {
                ProductName = productDto.ProductName.Trim(),
                Description = productDto.Description,
                Price = productDto.Price,
                StockQuantity = productDto.StockQuantity,
                Sku = productDto.Sku.Trim(),
                MinAgeMonths = productDto.MinAgeMonths,
                MaxAgeMonths = productDto.MaxAgeMonths,
                CategoryId = productDto.CategoryId,
                SellerId = productDto.SellerId,
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };

            await _productRepository.AddAsync(product);
            return product.ProductId;
        }

        // Update product
        public async Task<bool> UpdateProductAsync(UpdateProductDto productDto)
        {
            if (productDto == null ||
                productDto.ProductId <= 0 ||
                string.IsNullOrWhiteSpace(productDto.ProductName) ||
                productDto.Price <= 0 ||
                productDto.StockQuantity < 0 ||
                productDto.CategoryId <= 0 ||
                string.IsNullOrWhiteSpace(productDto.Sku) ||
                !IsValidAgeRange(
                    productDto.MinAgeMonths,
                    productDto.MaxAgeMonths))
            {
                return false;
            }

            if (await _productRepository.SkuExistsAsync(productDto.Sku, productDto.ProductId))
                return false;

            var product = await _productRepository
                .GetByIdAsync(productDto.ProductId);

            if (product == null)
                return false;

            product.ProductName = productDto.ProductName.Trim();
            product.Description = productDto.Description;
            product.Price = productDto.Price;
            if (productDto.StockQuantity.HasValue)
                product.StockQuantity = productDto.StockQuantity.Value;
            product.Sku = productDto.Sku.Trim();
            product.MinAgeMonths = productDto.MinAgeMonths;
            product.MaxAgeMonths = productDto.MaxAgeMonths;
            product.CategoryId = productDto.CategoryId;
            product.IsActive = productDto.IsActive;

            await _productRepository.UpdateAsync(product);

            return true;
        }

        // Set the stock only if it still has the value the caller last saw (optimistic check, atomic in SQL)
        public Task<bool> TrySetStockAsync(int productId, int expectedQuantity, int newQuantity) =>
            productId <= 0 || expectedQuantity < 0 || newQuantity < 0
                ? Task.FromResult(false)
                : _productRepository.TrySetStockAsync(productId, expectedQuantity, newQuantity);

        // Deactivate product
        public async Task<bool> DeactivateProductAsync(int id)
        {
            if (id <= 0)
                return false;

            return await _productRepository.DeactivateAsync(id);
        }

        // Map Entity to DTO
        private static ProductDto MapToDto(Product product)
        {
            return new ProductDto
            {
                ProductId = product.ProductId,
                ProductName = product.ProductName,
                Description = product.Description,
                Price = product.Price,
                StockQuantity = product.StockQuantity,
                Sku = product.Sku,
                IsActive = product.IsActive,
                MinAgeMonths = product.MinAgeMonths,
                MaxAgeMonths = product.MaxAgeMonths,
                CategoryId = product.CategoryId,
                CategoryName = product.Category?.CategoryName,
                SellerId = product.SellerId,
                StoreName = product.Seller?.StoreName,
                ImageUrls = product.ProductImages
                    .Select(image => image.ImageUrl)
                    .ToList()
            };
        }
        public async Task<List<ProductDto>> SearchProductsAsync(
    ProductSearchDto search)
        {
            if (search == null)
                return new List<ProductDto>();

            if (search.MinPrice < 0 || search.MaxPrice < 0)
                return new List<ProductDto>();

            if (search.MinPrice.HasValue &&
                search.MaxPrice.HasValue &&
                search.MinPrice.Value > search.MaxPrice.Value)
                return new List<ProductDto>();

            if (search.AgeMonths < 0)
                return new List<ProductDto>();

            var products = await _productRepository.SearchAsync(
                search.Keyword,
                search.CategoryId,
                search.MinPrice,
                search.MaxPrice,
                search.AgeMonths,
                search.MaterialId,
                search.InStockOnly);

            return products.Select(MapToDto).ToList();
        }
        // Validate age range
        private static bool IsValidAgeRange(int? minAge, int? maxAge)
        {
            if (minAge < 0 || maxAge < 0)
                return false;

            if (minAge.HasValue &&
                maxAge.HasValue &&
                minAge.Value > maxAge.Value)
                return false;

            return true;
        }
    }
}
