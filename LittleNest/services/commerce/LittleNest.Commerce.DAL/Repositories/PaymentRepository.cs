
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
        public async Task<StatusUpdateOutcome> UpdateStatusAsync(
            int paymentId,
            string paymentStatus,
            IReadOnlyCollection<string> allowedFrom,
            string? transactionReference = null)
        {
            await using var transaction = await _context.Database.BeginTransactionAsync();

            // Lock the row so two concurrent changes (e.g. Paid and Failed) are checked one after the other.
            await _context.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT PaymentID FROM Payments WITH (UPDLOCK, ROWLOCK) WHERE PaymentID = {paymentId}");

            var payment = await _context.Payments
                .FirstOrDefaultAsync(p => p.PaymentId == paymentId);

            if (payment == null)
                return StatusUpdateOutcome.NotFound;

            // Same status: allowed (e.g. adding the transaction reference to a Paid payment).
            if (payment.PaymentStatus != paymentStatus && !allowedFrom.Contains(payment.PaymentStatus))
                return StatusUpdateOutcome.NotAllowed;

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
            await transaction.CommitAsync();

            return StatusUpdateOutcome.Updated;
        }
    }
}
