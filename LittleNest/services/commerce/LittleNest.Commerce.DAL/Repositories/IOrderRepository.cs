
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface IOrderRepository
    {
        Task<int?> CreateOrderFromCartAsync(
            int userId,
            int addressId,
            string paymentMethod);

        Task<List<Order>> GetOrdersForUserAsync(int userId);

        Task<List<SellerOrder>> GetSellerOrdersAsync(int sellerId);

        Task<int?> GetSellerIdForSellerOrderAsync(int sellerOrderId);

        Task<int?> GetOrderUserIdAsync(int orderId);

        Task<Order?> GetOrderDetailsAsync(
            int orderId,
            int userId);
    }
}
