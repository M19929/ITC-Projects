
using LittleNest.Commerce.BLL.DTOs;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface ICartService
    {
        Task<CartDto?> GetCartAsync(int userId);

        Task<bool> AddToCartAsync(AddToCartDto dto);

        Task<bool> UpdateQuantityAsync(
            int userId,
            int productId,
            int quantity);

        Task<bool> RemoveItemAsync(
            int userId,
            int productId);

        Task<bool> ClearCartAsync(int userId);
    }
}
