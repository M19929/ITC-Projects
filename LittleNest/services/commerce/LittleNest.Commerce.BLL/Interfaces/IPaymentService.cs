
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface IPaymentService
    {
        Task<PaymentDto?> GetPaymentByIdAsync(int paymentId);

        Task<List<PaymentDto>> GetPaymentsByOrderIdAsync(int orderId);

        /// <summary>True when the status was changed (or already had that value).</summary>
        Task<bool> UpdatePaymentStatusAsync(
            int paymentId,
            string paymentStatus,
            string? transactionReference = null);

        /// <summary>Like <see cref="UpdatePaymentStatusAsync"/>, with the reason when it is refused.</summary>
        Task<StatusUpdateOutcome> ChangePaymentStatusAsync(
            int paymentId,
            string paymentStatus,
            string? transactionReference = null);
    }
}
