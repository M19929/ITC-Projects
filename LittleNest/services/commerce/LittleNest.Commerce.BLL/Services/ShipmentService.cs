
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Services
{
    public class ShipmentService : IShipmentService
    {
        private readonly IShipmentRepository _shipmentRepository;

        private static readonly HashSet<string> AllowedStatuses =
            new(StringComparer.OrdinalIgnoreCase)
            {
                "Pending",
                "Shipped",
                "InTransit",
                "Delivered",
                "Cancelled"
            };

        public ShipmentService(IShipmentRepository shipmentRepository)
        {
            _shipmentRepository = shipmentRepository;
        }

        public async Task<ShipmentDto?> GetShipmentByIdAsync(int shipmentId)
        {
            if (shipmentId <= 0)
                return null;

            var shipment = await _shipmentRepository.GetByIdAsync(shipmentId);

            if (shipment == null)
                return null;

            return MapToDto(shipment);
        }

        public async Task<List<ShipmentDto>> GetShipmentsBySellerOrderIdAsync(
            int sellerOrderId)
        {
            if (sellerOrderId <= 0)
                return new List<ShipmentDto>();

            var shipments = await _shipmentRepository
                .GetBySellerOrderIdAsync(sellerOrderId);

            return shipments.Select(MapToDto).ToList();
        }

        public async Task<bool> UpdateShipmentStatusAsync(
            int shipmentId,
            string shippingStatus)
        {
            if (shipmentId <= 0 ||
                string.IsNullOrWhiteSpace(shippingStatus))
            {
                return false;
            }

            shippingStatus = shippingStatus.Trim();

            if (!AllowedStatuses.Contains(shippingStatus))
                return false;

            // Normalize status before saving
            shippingStatus = AllowedStatuses.First(
                status => string.Equals(
                    status,
                    shippingStatus,
                    StringComparison.OrdinalIgnoreCase));

            return await _shipmentRepository.UpdateStatusAsync(
                shipmentId,
                shippingStatus);
        }

        private static ShipmentDto MapToDto(
            LittleNest.Commerce.DAL.Entities.Shipment shipment)
        {
            return new ShipmentDto
            {
                ShipmentId = shipment.ShipmentId,
                SellerOrderId = shipment.SellerOrderId,
                TrackingNumber = shipment.TrackingNumber,
                ShippingStatus = shipment.ShippingStatus,
                ShippedAt = shipment.ShippedAt,
                DeliveredAt = shipment.DeliveredAt
            };
        }
    }
}
