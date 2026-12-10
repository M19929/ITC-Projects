
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Services
{
    public class CartService : ICartService
    {
        private readonly ICartRepository _cartRepository;
        private readonly IProductRepository _productRepository;

        public CartService(
            ICartRepository cartRepository,
            IProductRepository productRepository)
        {
            _cartRepository = cartRepository;
            _productRepository = productRepository;
        }

        public async Task<CartDto?> GetCartAsync(int userId)
        {
            if (userId <= 0)
                return null;

            var cart = await _cartRepository.GetCartByUserIdAsync(userId);

            if (cart == null)
            {
                return new CartDto
                {
                    UserId = userId
                };
            }

            return new CartDto
            {
                CartId = cart.CartId,
                UserId = cart.UserId,
                Items = cart.CartItems.Select(item => new CartItemDto
                {
                    ProductId = item.ProductId,
                    ProductName = item.Product.ProductName,
                    ImageUrl = item.Product.ProductImages
                        .FirstOrDefault(image => image.IsPrimary)?.ImageUrl
                        ?? item.Product.ProductImages
                            .FirstOrDefault()?.ImageUrl,
                    UnitPrice = item.Product.Price,
                    Quantity = item.Quantity,
                    StockQuantity = item.Product.StockQuantity
                }).ToList()
            };
        }

        public async Task<bool> AddToCartAsync(AddToCartDto dto)
        {
            if (dto.UserId <= 0 ||
                dto.ProductId <= 0 ||
                dto.Quantity <= 0)
                return false;

            var product = await _productRepository.GetByIdAsync(dto.ProductId);

            if (product == null ||
                !product.IsActive ||
                product.StockQuantity <= 0)
                return false;

            var cart = await _cartRepository.GetOrCreateCartAsync(dto.UserId);

            var existingItem = cart.CartItems?
                .FirstOrDefault(item => item.ProductId == dto.ProductId);

            var currentQuantity = existingItem?.Quantity ?? 0;
            var newQuantity = currentQuantity + dto.Quantity;

            if (newQuantity > product.StockQuantity)
                return false;

            return await _cartRepository.AddItemAsync(
                cart.CartId,
                dto.ProductId,
                dto.Quantity);
        }

        public async Task<bool> UpdateQuantityAsync(
            int userId,
            int productId,
            int quantity)
        {
            if (userId <= 0 || productId <= 0 || quantity <= 0)
                return false;

            var cart = await _cartRepository.GetCartByUserIdAsync(userId);

            if (cart == null)
                return false;

            var item = cart.CartItems
                .FirstOrDefault(ci => ci.ProductId == productId);

            if (item == null)
                return false;

            var product = await _productRepository.GetByIdAsync(productId);

            if (product == null ||
                !product.IsActive ||
                quantity > product.StockQuantity)
                return false;

            return await _cartRepository.UpdateItemQuantityAsync(
                cart.CartId,
                productId,
                quantity);
        }

        public async Task<bool> RemoveItemAsync(
            int userId,
            int productId)
        {
            if (userId <= 0 || productId <= 0)
                return false;

            var cart = await _cartRepository.GetCartByUserIdAsync(userId);

            if (cart == null)
                return false;

            return await _cartRepository.RemoveItemAsync(
                cart.CartId,
                productId);
        }

        public async Task<bool> ClearCartAsync(int userId)
        {
            if (userId <= 0)
                return false;

            var cart = await _cartRepository.GetCartByUserIdAsync(userId);

            if (cart == null)
                return true;

            return await _cartRepository.ClearCartAsync(cart.CartId);
        }
    }
}

