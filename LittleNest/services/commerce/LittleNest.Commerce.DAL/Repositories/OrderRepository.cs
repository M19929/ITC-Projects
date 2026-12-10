
using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using System.Data;

namespace LittleNest.Commerce.DAL.Repositories
{
    public class OrderRepository : IOrderRepository
    {
        private readonly LittleNestDbContext _context;

        public OrderRepository(LittleNestDbContext context)
        {
            _context = context;
        }

        public async Task<int?> CreateOrderFromCartAsync(
            int userId,
            int addressId,
            string paymentMethod)
        {
            if (userId <= 0 ||
                addressId <= 0 ||
                string.IsNullOrWhiteSpace(paymentMethod))
            {
                return null;
            }

            await using var transaction =
                await _context.Database.BeginTransactionAsync(
                    IsolationLevel.Serializable);

            try
            {
                // 1. Verify address belongs to user
                var address = await _context.Addresses
                    .FirstOrDefaultAsync(a =>
                        a.AddressId == addressId &&
                        a.UserId == userId);

                if (address == null)
                    return null;

                // 2. Get cart with products
                var cart = await _context.Carts
                    .Include(c => c.CartItems)
                        .ThenInclude(ci => ci.Product)
                    .FirstOrDefaultAsync(c => c.UserId == userId);

                if (cart == null || !cart.CartItems.Any())
                    return null;

                // 3. Validate products and stock
                foreach (var item in cart.CartItems)
                {
                    var product = item.Product;

                    if (product == null ||
                        !product.IsActive ||
                        item.Quantity <= 0 ||
                        product.StockQuantity < item.Quantity)
                    {
                        return null;
                    }
                }

                // 4. Calculate total
                decimal totalAmount = cart.CartItems.Sum(item =>
                    item.Product.Price * item.Quantity);

                // 5. Create main order
                var order = new Order
                {
                    UserId = userId,
                    AddressId = addressId,
                    TotalAmount = totalAmount,
                    OrderStatus = "Pending"
                };

                await _context.Orders.AddAsync(order);
                await _context.SaveChangesAsync();

                // 6. Split products by seller
                var sellerGroups = cart.CartItems
                    .GroupBy(item => item.Product.SellerId);

                foreach (var group in sellerGroups)
                {
                    decimal sellerSubtotal = group.Sum(item =>
                        item.Product.Price * item.Quantity);

                    // Create seller order
                    var sellerOrder = new SellerOrder
                    {
                        OrderId = order.OrderId,
                        SellerId = group.Key,
                        Subtotal = sellerSubtotal,
                        Status = "Pending"
                    };

                    await _context.SellerOrders.AddAsync(sellerOrder);
                    await _context.SaveChangesAsync();

                    // 7. Create shipment for this seller order
                    var shipment = new Shipment
                    {
                        SellerOrderId = sellerOrder.SellerOrderId,
                        ShippingStatus = "Pending",
                        TrackingNumber = null,
                        ShippedAt = null,
                        DeliveredAt = null
                    };

                    await _context.Shipments.AddAsync(shipment);

                    // 8. Create order items and decrease stock
                    foreach (var item in group)
                    {
                        var orderItem = new OrderItem
                        {
                            SellerOrderId = sellerOrder.SellerOrderId,
                            ProductId = item.ProductId,
                            Quantity = item.Quantity,
                            UnitPrice = item.Product.Price
                        };

                        await _context.OrderItems.AddAsync(orderItem);

                        item.Product.StockQuantity -= item.Quantity;
                    }
                }

                // 9. Create pending payment
                var payment = new Payment
                {
                    OrderId = order.OrderId,
                    Amount = totalAmount,
                    PaymentMethod = paymentMethod,
                    PaymentStatus = "Pending",
                    PaymentDate = null
                };

                await _context.Payments.AddAsync(payment);

                // 10. Clear cart
                _context.CartItems.RemoveRange(cart.CartItems);

                await _context.SaveChangesAsync();

                await transaction.CommitAsync();

                return order.OrderId;
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }

        public async Task<List<Order>> GetOrdersForUserAsync(int userId)
        {
            return await _context.Orders
                .AsNoTracking()
                .Where(o => o.UserId == userId)
                .OrderByDescending(o => o.OrderDate)
                .ThenByDescending(o => o.OrderId)
                .ToListAsync();
        }

        public async Task<List<SellerOrder>> GetSellerOrdersAsync(int sellerId)
        {
            return await _context.SellerOrders
                .AsNoTracking()
                .Where(so => so.SellerId == sellerId)
                .Include(so => so.Order)
                .Include(so => so.Shipments)
                .Include(so => so.OrderItems)
                    .ThenInclude(oi => oi.Product)
                        .ThenInclude(p => p.ProductImages)
                .OrderByDescending(so => so.SellerOrderId)
                .ToListAsync();
        }

        public async Task<int?> GetSellerIdForSellerOrderAsync(int sellerOrderId)
        {
            return await _context.SellerOrders
                .Where(so => so.SellerOrderId == sellerOrderId)
                .Select(so => (int?)so.SellerId)
                .FirstOrDefaultAsync();
        }

        public async Task<int?> GetOrderUserIdAsync(int orderId)
        {
            return await _context.Orders
                .Where(o => o.OrderId == orderId)
                .Select(o => (int?)o.UserId)
                .FirstOrDefaultAsync();
        }

        // Get order details
        public async Task<Order?> GetOrderDetailsAsync(
            int orderId,
            int userId)
        {
            return await _context.Orders
                .AsNoTracking()
                .Where(o =>
                    o.OrderId == orderId &&
                    o.UserId == userId)
                .Include(o => o.SellerOrders)
                    .ThenInclude(so => so.Seller)
                .Include(o => o.SellerOrders)
                    .ThenInclude(so => so.Shipments)
                .Include(o => o.SellerOrders)
                    .ThenInclude(so => so.OrderItems)
                        .ThenInclude(oi => oi.Product)
                            .ThenInclude(p => p.ProductImages)
                .FirstOrDefaultAsync();
        }
    }
}
