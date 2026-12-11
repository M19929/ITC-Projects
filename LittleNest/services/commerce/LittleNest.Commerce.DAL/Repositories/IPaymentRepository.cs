
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface IPaymentRepository
    {
        Task<Payment?> GetByIdAsync(int paymentId);

        Task<List<Payment>> GetByOrderIdAsync(int orderId);

        /// <summary>Moves the payment to <paramref name="paymentStatus"/> if its current status is in <paramref name="allowedFrom"/>.</summary>
        Task<StatusUpdateOutcome> UpdateStatusAsync(
            int paymentId,
            string paymentStatus,
            IReadOnlyCollection<string> allowedFrom,
            string? transactionReference = null);
    }
}
