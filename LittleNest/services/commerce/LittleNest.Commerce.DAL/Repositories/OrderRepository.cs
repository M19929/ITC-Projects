
using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;
using System.Data;

namespace LittleNest.Commerce.DAL.Repositories
{
    public class OrderRepository : IOrderRepository
    {
        private readonly LittleNestDbContext _context;

        /// <summary>Largest amount Orders.TotalAmount / SellerOrders.Subtotal (decimal(10,2)) can hold.</summary>
        public const decimal MaxOrderAmount = 99_999_999.99m;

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

            // Read committed + explicit locks (steps 2 and 5) rather than Serializable: under Serializable two
            // checkouts of the same product both held shared locks on its row and then both tried to upgrade them
            // to update the stock, so SQL Server killed one of them as a deadlock victim (HTTP 500).
            await using var transaction =
                await _context.Database.BeginTransactionAsync(
                    IsolationLevel.ReadCommitted);

            try
            {
                // 1. Verify address belongs to user
                var address = await _context.Addresses
                    .FirstOrDefaultAsync(a =>
                        a.AddressId == addressId &&
                        a.UserId == userId);

                if (address == null)
                    return null;

                // 2. Lock this user's cart row until commit. A second checkout of the same cart (double click,
                //    two tabs) waits here, then finds the cart empty instead of ordering it twice.
                await _context.Database.ExecuteSqlInterpolatedAsync(
                    $"SELECT CartID FROM Carts WITH (UPDLOCK, ROWLOCK) WHERE UserID = {userId}");

                // Get cart with products
                var cart = await _context.Carts
                    .Include(c => c.CartItems)
                        .ThenInclude(ci => ci.Product)
                    .FirstOrDefaultAsync(c => c.UserId == userId);

                if (cart == null || !cart.CartItems.Any())
                    return null;

                // 3. Validate products and stock (re-checked atomically in step 5)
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

                // 4. Calculate total (must fit the decimal(10,2) columns; the API reports this case as a 400)
                decimal totalAmount = cart.CartItems.Sum(item =>
                    item.Product.Price * item.Quantity);

                if (totalAmount > MaxOrderAmount)
                    return null;

                // 5. Reserve the stock: one atomic conditional UPDATE per product, always in ProductId order, so
                //    concurrent checkouts lock products in the same order (no deadlock) and wait for each other
                //    instead. The WHERE re-checks status and stock under the row lock: a product that sold out
                //    or was deactivated meanwhile stops the checkout, and stock can never go negative.
                foreach (var item in cart.CartItems.OrderBy(i => i.ProductId))
                {
                    var productId = item.ProductId;
                    var quantity = item.Quantity;
                    var reserved = await _context.Products
                        .Where(p => p.ProductId == productId && p.IsActive && p.StockQuantity >= quantity)
                        .ExecuteUpdateAsync(s => s.SetProperty(p => p.StockQuantity, p => p.StockQuantity - quantity));

                    if (reserved == 0)
                    {
                        await transaction.RollbackAsync();
                        return null;
                    }
                }

                // 6. Create main order
                var order = new Order
                {
                    UserId = userId,
                    AddressId = addressId,
                    TotalAmount = totalAmount,
                    OrderStatus = "Pending"
                };

                await _context.Orders.AddAsync(order);
                await _context.SaveChangesAsync();

                // 7. Split products by seller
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

                    // 8. Create shipment for this seller order
                    var shipment = new Shipment
                    {
                        SellerOrderId = sellerOrder.SellerOrderId,
                        ShippingStatus = "Pending",
                        TrackingNumber = null,
                        ShippedAt = null,
                        DeliveredAt = null
                    };

                    await _context.Shipments.AddAsync(shipment);

                    // 9. Create order items (stock was already reserved in step 5)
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
                    }
                }

                // 10. Create pending payment
                var payment = new Payment
                {
                    OrderId = order.OrderId,
                    Amount = totalAmount,
                    PaymentMethod = paymentMethod,
                    PaymentStatus = "Pending",
                    PaymentDate = null
                };

                await _context.Payments.AddAsync(payment);

                // 11. Clear cart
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
