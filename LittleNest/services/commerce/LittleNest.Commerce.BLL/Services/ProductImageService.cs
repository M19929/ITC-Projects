
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Entities;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Services
{
    public class ProductImageService : IProductImageService
    {
        private readonly IProductImageRepository _imageRepository;
        private readonly IProductRepository _productRepository;

        public ProductImageService(
            IProductImageRepository imageRepository,
            IProductRepository productRepository)
        {
            _imageRepository = imageRepository;
            _productRepository = productRepository;
        }

        public async Task<List<ProductImageDto>> GetProductImagesAsync(
            int productId)
        {
            var images = await _imageRepository.GetByProductIdAsync(productId);

            return images.Select(image => new ProductImageDto
            {
                ImageId = image.ImageId,
                ProductId = image.ProductId,
                ImageUrl = image.ImageUrl,
                IsPrimary = image.IsPrimary
            }).ToList();
        }

        public async Task<bool> AddImageAsync(
            int productId,
            string imageUrl,
            bool isPrimary)
        {
            if (productId <= 0 || string.IsNullOrWhiteSpace(imageUrl))
                return false;

            var product = await _productRepository.GetByIdAsync(productId);

            if (product == null)
                return false;

            var existingImages =
                await _imageRepository.GetByProductIdAsync(productId);

            bool makePrimary = isPrimary || !existingImages.Any();

            var image = new ProductImage
            {
                ProductId = productId,
                ImageUrl = imageUrl,
                IsPrimary = false
            };

            await _imageRepository.AddAsync(image);

            if (makePrimary)
            {
                await _imageRepository.SetPrimaryAsync(
                    image.ImageId,
                    productId);
            }

            return true;
        }

        public async Task<bool> DeleteImageAsync(int imageId)
        {
            if (imageId <= 0)
                return false;

            await _imageRepository.DeleteAsync(imageId);

            return true;
        }

        public async Task<bool> SetPrimaryImageAsync(
            int imageId,
            int productId)
        {
            if (imageId <= 0 || productId <= 0)
                return false;

            var images =
                await _imageRepository.GetByProductIdAsync(productId);

            var imageExists = images.Any(i => i.ImageId == imageId);

            if (!imageExists)
                return false;

            await _imageRepository.SetPrimaryAsync(imageId, productId);

            return true;
        }
    }
}
