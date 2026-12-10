
using LittleNest.Commerce.BLL.DTOs;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface IOrderService
    {
        Task<int?> CheckoutAsync(CheckoutDto checkoutDto);

        Task<List<OrderDto>> GetOrdersForUserAsync(int userId);

        Task<List<SellerOrderSummaryDto>> GetSellerOrdersAsync(int sellerId);

        Task<int?> GetSellerIdForSellerOrderAsync(int sellerOrderId);

        Task<int?> GetOrderUserIdAsync(int orderId);

        Task<OrderDetailsDto?> GetOrderDetailsAsync(
            int orderId,
            int userId);
    }
}
