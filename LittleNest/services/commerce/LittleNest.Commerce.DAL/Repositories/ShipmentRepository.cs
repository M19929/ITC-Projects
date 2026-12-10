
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
        public async Task<bool> UpdateStatusAsync(
            int shipmentId,
            string shippingStatus)
        {
            await using var transaction =
                await _context.Database.BeginTransactionAsync();

            try
            {
                // Get shipment with related SellerOrder and main Order
                var shipment = await _context.Shipments
                    .Include(s => s.SellerOrder)
                        .ThenInclude(so => so.Order)
                            .ThenInclude(o => o.SellerOrders)
                    .FirstOrDefaultAsync(s => s.ShipmentId == shipmentId);

                if (shipment == null)
                    return false;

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
                sellerOrder.Status = shippingStatus;

                // Get all SellerOrders belonging to the main Order
                var sellerOrders = sellerOrder.Order.SellerOrders;

                var statuses = sellerOrders
                    .Select(so => so.Status)
                    .ToList();

                // Calculate main Order status
                string orderStatus;

                if (statuses.All(s => s == "Delivered"))
                {
                    orderStatus = "Delivered";
                }
                else if (statuses.All(s => s == "Cancelled"))
                {
                    orderStatus = "Cancelled";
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

                return true;
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }
    }
}
