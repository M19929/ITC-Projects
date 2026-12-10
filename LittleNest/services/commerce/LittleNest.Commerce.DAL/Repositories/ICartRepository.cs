
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface ICartRepository
    {
        Task<Cart?> GetCartByUserIdAsync(int userId);

        Task<Cart> GetOrCreateCartAsync(int userId);

        Task<bool> AddItemAsync(int cartId, int productId, int quantity);

        Task<bool> UpdateItemQuantityAsync(
            int cartId,
            int productId,
            int quantity);

        Task<bool> RemoveItemAsync(int cartId, int productId);

        Task<bool> ClearCartAsync(int cartId);
    }
}
