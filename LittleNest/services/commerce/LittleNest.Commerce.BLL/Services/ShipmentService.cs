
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

        /// <summary>
        /// Allowed moves: forward only along Pending → Shipped → InTransit → Delivered (steps may be skipped),
        /// and Cancelled only while still Pending. Delivered and Cancelled are final.
        /// </summary>
        public static readonly IReadOnlyDictionary<string, string[]> NextStatuses =
            new Dictionary<string, string[]>
            {
                ["Pending"] = ["Shipped", "InTransit", "Delivered", "Cancelled"],
                ["Shipped"] = ["InTransit", "Delivered"],
                ["InTransit"] = ["Delivered"],
                ["Delivered"] = [],
                ["Cancelled"] = []
            };

        public static IReadOnlyCollection<string> AllowedFrom(string target) =>
            NextStatuses.Where(kv => kv.Value.Contains(target)).Select(kv => kv.Key).ToArray();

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
            string shippingStatus) =>
            await ChangeShipmentStatusAsync(shipmentId, shippingStatus) == StatusUpdateOutcome.Updated;

        public async Task<StatusUpdateOutcome> ChangeShipmentStatusAsync(
            int shipmentId,
            string shippingStatus)
        {
            if (shipmentId <= 0)
                return StatusUpdateOutcome.NotFound;

            if (string.IsNullOrWhiteSpace(shippingStatus))
                return StatusUpdateOutcome.InvalidStatus;

            shippingStatus = shippingStatus.Trim();

            if (!AllowedStatuses.Contains(shippingStatus))
                return StatusUpdateOutcome.InvalidStatus;

            // Normalize status before saving
            shippingStatus = AllowedStatuses.First(
                status => string.Equals(
                    status,
                    shippingStatus,
                    StringComparison.OrdinalIgnoreCase));

            return await _shipmentRepository.UpdateStatusAsync(
                shipmentId,
                shippingStatus,
                AllowedFrom(shippingStatus));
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
