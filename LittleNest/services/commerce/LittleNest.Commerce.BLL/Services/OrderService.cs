
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Services
{
    public class OrderService : IOrderService
    {
        private readonly IOrderRepository _orderRepository;

        public OrderService(IOrderRepository orderRepository)
        {
            _orderRepository = orderRepository;
        }

        /// <summary>Accepted payment methods (same values as Identity's PaymentMethod enum).</summary>
        public static readonly IReadOnlyList<string> PaymentMethods =
            new[] { "CashOnDelivery", "CreditCard", "DebitCard", "Wallet" };

        /// <summary>Largest order total the database can store (Orders.TotalAmount is decimal(10,2)).</summary>
        public const decimal MaxOrderTotal = OrderRepository.MaxOrderAmount;

        public static string? NormalizePaymentMethod(string? value) =>
            PaymentMethods.FirstOrDefault(m => string.Equals(m, value?.Trim(), StringComparison.OrdinalIgnoreCase));

        public async Task<int?> CheckoutAsync(CheckoutDto checkoutDto)
        {
            if (checkoutDto == null ||
                checkoutDto.UserId <= 0 ||
                checkoutDto.AddressId <= 0 ||
                string.IsNullOrWhiteSpace(checkoutDto.PaymentMethod) ||
                checkoutDto.PaymentMethod.Length > 50)
            {
                return null;
            }

            var paymentMethod = NormalizePaymentMethod(checkoutDto.PaymentMethod);
            if (paymentMethod == null)
                return null;

            return await _orderRepository.CreateOrderFromCartAsync(
                checkoutDto.UserId,
                checkoutDto.AddressId,
                paymentMethod);
        }

        public async Task<List<OrderDto>> GetOrdersForUserAsync(int userId)
        {
            if (userId <= 0)
                return new List<OrderDto>();

            var orders = await _orderRepository.GetOrdersForUserAsync(userId);
            return orders.Select(o => new OrderDto
            {
                OrderId = o.OrderId,
                UserId = o.UserId,
                AddressId = o.AddressId,
                OrderDate = o.OrderDate,
                TotalAmount = o.TotalAmount,
                OrderStatus = o.OrderStatus
            }).ToList();
        }

        public async Task<List<SellerOrderSummaryDto>> GetSellerOrdersAsync(int sellerId)
        {
            if (sellerId <= 0)
                return new List<SellerOrderSummaryDto>();

            var sellerOrders = await _orderRepository.GetSellerOrdersAsync(sellerId);
            return sellerOrders.Select(so => new SellerOrderSummaryDto
            {
                SellerOrderId = so.SellerOrderId,
                OrderId = so.OrderId,
                OrderDate = so.Order.OrderDate,
                Subtotal = so.Subtotal,
                Status = so.Status,
                Items = so.OrderItems.Select(item => new OrderItemDetailsDto
                {
                    ProductId = item.ProductId,
                    ProductName = item.Product.ProductName,
                    ImageUrl = item.Product.ProductImages.FirstOrDefault(img => img.IsPrimary)?.ImageUrl
                               ?? item.Product.ProductImages.FirstOrDefault()?.ImageUrl,
                    Quantity = item.Quantity,
                    UnitPrice = item.UnitPrice
                }).ToList(),
                Shipments = so.Shipments.Select(MapShipment).ToList()
            }).ToList();
        }

        public Task<int?> GetSellerIdForSellerOrderAsync(int sellerOrderId) =>
            sellerOrderId <= 0 ? Task.FromResult<int?>(null) : _orderRepository.GetSellerIdForSellerOrderAsync(sellerOrderId);

        public Task<int?> GetOrderUserIdAsync(int orderId) =>
            orderId <= 0 ? Task.FromResult<int?>(null) : _orderRepository.GetOrderUserIdAsync(orderId);

        private static ShipmentDto MapShipment(LittleNest.Commerce.DAL.Entities.Shipment s) => new()
        {
            ShipmentId = s.ShipmentId,
            SellerOrderId = s.SellerOrderId,
            TrackingNumber = s.TrackingNumber,
            ShippingStatus = s.ShippingStatus,
            ShippedAt = s.ShippedAt,
            DeliveredAt = s.DeliveredAt
        };

        public async Task<OrderDetailsDto?> GetOrderDetailsAsync(
            int orderId,
            int userId)
        {
            if (orderId <= 0 || userId <= 0)
                return null;

            var order = await _orderRepository.GetOrderDetailsAsync(
                orderId,
                userId);

            if (order == null)
                return null;

            return new OrderDetailsDto
            {
                OrderId = order.OrderId,
                AddressId = order.AddressId,
                OrderDate = order.OrderDate,
                TotalAmount = order.TotalAmount,
                OrderStatus = order.OrderStatus,

                SellerOrders = order.SellerOrders.Select(so =>
                    new SellerOrderDetailsDto
                    {
                        SellerOrderId = so.SellerOrderId,
                        SellerId = so.SellerId,
                        StoreName = so.Seller.StoreName,
                        Shipments = so.Shipments.Select(MapShipment).ToList(),
                        Subtotal = so.Subtotal,
                        Status = so.Status,

                        Items = so.OrderItems.Select(item =>
                            new OrderItemDetailsDto
                            {
                                ProductId = item.ProductId,
                                ProductName = item.Product.ProductName,

                                ImageUrl = item.Product.ProductImages
                                    .FirstOrDefault(img => img.IsPrimary)?.ImageUrl
                                    ?? item.Product.ProductImages
                                        .FirstOrDefault()?.ImageUrl,

                                Quantity = item.Quantity,
                                UnitPrice = item.UnitPrice
                            }).ToList()
                    }).ToList()
            };
        }
    }
}
