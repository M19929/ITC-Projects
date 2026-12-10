
namespace LittleNest.Commerce.BLL.DTOs
{
    public class ShipmentDto
    {
        public int ShipmentId { get; set; }

        public int SellerOrderId { get; set; }

        public string? TrackingNumber { get; set; }

        public string ShippingStatus { get; set; } = string.Empty;

        public DateTime? ShippedAt { get; set; }

        public DateTime? DeliveredAt { get; set; }
    }
}
