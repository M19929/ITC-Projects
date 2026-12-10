
using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.DAL.Repositories
{
    public class PaymentRepository : IPaymentRepository
    {
        private readonly LittleNestDbContext _context;

        public PaymentRepository(LittleNestDbContext context)
        {
            _context = context;
        }

        // Get payment by ID
        public async Task<Payment?> GetByIdAsync(int paymentId)
        {
            return await _context.Payments
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.PaymentId == paymentId);
        }

        // Get all payments for a specific order
        public async Task<List<Payment>> GetByOrderIdAsync(int orderId)
        {
            return await _context.Payments
                .AsNoTracking()
                .Where(p => p.OrderId == orderId)
                .OrderByDescending(p => p.PaymentDate)
                .ToListAsync();
        }

        // Update payment status
        public async Task<bool> UpdateStatusAsync(
            int paymentId,
            string paymentStatus,
            string? transactionReference = null)
        {
            var payment = await _context.Payments
                .FirstOrDefaultAsync(p => p.PaymentId == paymentId);

            if (payment == null)
                return false;

            payment.PaymentStatus = paymentStatus;

            if (!string.IsNullOrWhiteSpace(transactionReference))
            {
                payment.TransactionReference = transactionReference;
            }

            if (paymentStatus == "Paid")
            {
                payment.PaymentDate ??= DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();

            return true;
        }
    }
}
