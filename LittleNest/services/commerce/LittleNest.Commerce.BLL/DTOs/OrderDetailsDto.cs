
namespace LittleNest.Commerce.BLL.DTOs
{
    public class OrderDetailsDto
    {
        public int OrderId { get; set; }

        public int AddressId { get; set; }
        public DateTime? OrderDate { get; set; }
        public decimal TotalAmount { get; set; }
        public string OrderStatus { get; set; } = string.Empty;

        public List<SellerOrderDetailsDto> SellerOrders { get; set; } = new();
    }

    public class SellerOrderDetailsDto
    {
        public int SellerOrderId { get; set; }

        public int SellerId { get; set; }

        public List<ShipmentDto> Shipments { get; set; } = new();
        public string StoreName { get; set; } = string.Empty;
        public decimal Subtotal { get; set; }
        public string Status { get; set; } = string.Empty;

        public List<OrderItemDetailsDto> Items { get; set; } = new();
    }

    public class OrderItemDetailsDto
    {
        public int ProductId { get; set; }
        public string ProductName { get; set; } = string.Empty;
        public string? ImageUrl { get; set; }
        public int Quantity { get; set; }
        public decimal UnitPrice { get; set; }

        public decimal Subtotal => Quantity * UnitPrice;
    }

    public class SellerOrderSummaryDto
    {
        public int SellerOrderId { get; set; }
        public int OrderId { get; set; }
        public DateTime? OrderDate { get; set; }
        public decimal Subtotal { get; set; }
        public string Status { get; set; } = string.Empty;
        public List<OrderItemDetailsDto> Items { get; set; } = new();
        public List<ShipmentDto> Shipments { get; set; } = new();
    }
}
