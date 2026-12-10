
using LittleNest.Commerce.BLL.DTOs;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface IPaymentService
    {
        Task<PaymentDto?> GetPaymentByIdAsync(int paymentId);

        Task<List<PaymentDto>> GetPaymentsByOrderIdAsync(int orderId);

        Task<bool> UpdatePaymentStatusAsync(
            int paymentId,
            string paymentStatus,
            string? transactionReference = null);
    }
}
