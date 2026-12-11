
using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.DAL.Repositories
{
    public class ShipmentRepository : IShipmentRepository
    {
        private readonly LittleNestDbContext _context;

        public ShipmentRepository(LittleNestDbContext context)
        {
            _context = context;
        }

        // Get shipment by ID
        public async Task<Shipment?> GetByIdAsync(int shipmentId)
        {
            return await _context.Shipments
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.ShipmentId == shipmentId);
        }

        // Get all shipments for a SellerOrder
        public async Task<List<Shipment>> GetBySellerOrderIdAsync(
            int sellerOrderId)
        {
            return await _context.Shipments
                .AsNoTracking()
                .Where(s => s.SellerOrderId == sellerOrderId)
                .OrderBy(s => s.ShipmentId)
                .ToListAsync();
        }

        // Update shipment, SellerOrder and main Order status
        public async Task<StatusUpdateOutcome> UpdateStatusAsync(
            int shipmentId,
            string shippingStatus,
            IReadOnlyCollection<string> allowedFrom)
        {
            await using var transaction =
                await _context.Database.BeginTransactionAsync();

            try
            {
                // Lock the order row: status changes of one order (any of its shipments) are applied one after
                // the other, each checked against what the previous one left, and the order roll-up below sees
                // the other seller orders' current status.
                await _context.Database.ExecuteSqlInterpolatedAsync(
                    $@"SELECT o.OrderID FROM Orders o WITH (UPDLOCK, ROWLOCK)
                       JOIN SellerOrders so ON so.OrderID = o.OrderID
                       JOIN Shipments s ON s.SellerOrderID = so.SellerOrderID
                       WHERE s.ShipmentID = {shipmentId}");

                // Get shipment with related SellerOrder (and its items) and main Order
                var shipment = await _context.Shipments
                    .Include(s => s.SellerOrder)
                        .ThenInclude(so => so.Order)
                            .ThenInclude(o => o.SellerOrders)
                    .Include(s => s.SellerOrder)
                        .ThenInclude(so => so.OrderItems)
                    .FirstOrDefaultAsync(s => s.ShipmentId == shipmentId);

                if (shipment == null)
                    return StatusUpdateOutcome.NotFound;

                if (shipment.ShippingStatus == shippingStatus)
                    return StatusUpdateOutcome.Updated; // already there: nothing to change

                if (!allowedFrom.Contains(shipment.ShippingStatus))
                    return StatusUpdateOutcome.NotAllowed;

                // Update shipment status
                shipment.ShippingStatus = shippingStatus;

                // Set shipping date
                if (shippingStatus == "Shipped" ||
                    shippingStatus == "InTransit")
                {
                    shipment.ShippedAt ??= DateTime.UtcNow;
                }
                // Set delivery date
                else if (shippingStatus == "Delivered")
                {
                    shipment.ShippedAt ??= DateTime.UtcNow;
                    shipment.DeliveredAt ??= DateTime.UtcNow;
                }

                // Update related SellerOrder
                var sellerOrder = shipment.SellerOrder;
                var wasCancelled = sellerOrder.Status == "Cancelled";
                sellerOrder.Status = shippingStatus;

                // Cancelled (only possible before shipping): put the items back in stock, once per seller order.
                // Atomic increments in ProductId order, the same lock order checkout uses.
                if (shippingStatus == "Cancelled" && !wasCancelled)
                {
                    foreach (var line in sellerOrder.OrderItems.GroupBy(i => i.ProductId).OrderBy(g => g.Key))
                    {
                        var productId = line.Key;
                        var quantity = line.Sum(i => i.Quantity);
                        await _context.Products
                            .Where(p => p.ProductId == productId)
                            .ExecuteUpdateAsync(s => s.SetProperty(p => p.StockQuantity, p => p.StockQuantity + quantity));
                    }
                }

                // Get all SellerOrders belonging to the main Order. Cancelled ones do not count while others are
                // still active (Delivered + Cancelled is Delivered, not PartiallyDelivered forever).
                var allStatuses = sellerOrder.Order.SellerOrders
                    .Select(so => so.Status)
                    .ToList();
                var statuses = allStatuses.Where(s => s != "Cancelled").ToList();

                // Calculate main Order status
                string orderStatus;

                if (statuses.Count == 0)
                {
                    orderStatus = "Cancelled";
                }
                else if (statuses.All(s => s == "Delivered"))
                {
                    orderStatus = "Delivered";
                }
                else if (statuses.Any(s => s == "Delivered"))
                {
                    orderStatus = "PartiallyDelivered";
                }
                else if (statuses.Any(s => s == "InTransit"))
                {
                    orderStatus = statuses.All(s =>
                        s == "InTransit" ||
                        s == "Delivered" ||
                        s == "Cancelled")
                        ? "InTransit"
                        : "PartiallyShipped";
                }
                else if (statuses.Any(s => s == "Shipped"))
                {
                    orderStatus = statuses.All(s =>
                        s == "Shipped" ||
                        s == "Cancelled")
                        ? "Shipped"
                        : "PartiallyShipped";
                }
                else if (statuses.All(s => s == "Pending"))
                {
                    orderStatus = "Pending";
                }
                else
                {
                    orderStatus = "Processing";
                }

                // Update main Order status
                sellerOrder.Order.OrderStatus = orderStatus;

                // Save changes
                await _context.SaveChangesAsync();

                // Commit transaction
                await transaction.CommitAsync();

                return StatusUpdateOutcome.Updated;
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }
    }
}
