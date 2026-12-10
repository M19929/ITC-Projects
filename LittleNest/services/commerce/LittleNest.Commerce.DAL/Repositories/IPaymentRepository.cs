
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface IPaymentRepository
    {
        Task<Payment?> GetByIdAsync(int paymentId);

        Task<List<Payment>> GetByOrderIdAsync(int orderId);

        Task<bool> UpdateStatusAsync(
            int paymentId,
            string paymentStatus,
            string? transactionReference = null);
    }
}
