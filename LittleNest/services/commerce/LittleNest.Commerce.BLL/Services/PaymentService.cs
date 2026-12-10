
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Services
{
    public class PaymentService : IPaymentService
    {
        private readonly IPaymentRepository _paymentRepository;

        public PaymentService(IPaymentRepository paymentRepository)
        {
            _paymentRepository = paymentRepository;
        }

        public async Task<PaymentDto?> GetPaymentByIdAsync(int paymentId)
        {
            if (paymentId <= 0)
                return null;

            var payment = await _paymentRepository.GetByIdAsync(paymentId);

            if (payment == null)
                return null;

            return MapToDto(payment);
        }

        public async Task<List<PaymentDto>> GetPaymentsByOrderIdAsync(int orderId)
        {
            if (orderId <= 0)
                return new List<PaymentDto>();

            var payments = await _paymentRepository.GetByOrderIdAsync(orderId);

            return payments.Select(MapToDto).ToList();
        }

        public async Task<bool> UpdatePaymentStatusAsync(
            int paymentId,
            string paymentStatus,
            string? transactionReference = null)
        {
            if (paymentId <= 0 || string.IsNullOrWhiteSpace(paymentStatus))
                return false;

            var allowedStatuses = new[]
            {
                "Pending",
                "Paid",
                "Failed",
                "Refunded"
            };

            var normalizedStatus = allowedStatuses.FirstOrDefault(
                status => status.Equals(
                    paymentStatus.Trim(),
                    StringComparison.OrdinalIgnoreCase));

            if (normalizedStatus == null)
                return false;

            return await _paymentRepository.UpdateStatusAsync(
                paymentId,
                normalizedStatus,
                transactionReference);
        }

        private static PaymentDto MapToDto(
            LittleNest.Commerce.DAL.Entities.Payment payment)
        {
            return new PaymentDto
            {
                PaymentId = payment.PaymentId,
                OrderId = payment.OrderId,
                Amount = payment.Amount,
                PaymentMethod = payment.PaymentMethod,
                PaymentStatus = payment.PaymentStatus,
                TransactionReference = payment.TransactionReference,
                PaymentDate = payment.PaymentDate
            };
        }
    }
}
