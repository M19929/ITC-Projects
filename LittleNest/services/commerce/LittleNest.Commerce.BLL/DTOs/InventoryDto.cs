
namespace LittleNest.Commerce.BLL.DTOs
{
    public class InventoryDto
    {
        public int ProductId { get; set; }

        public int SellerId { get; set; }

        public string ProductName { get; set; } = string.Empty;

        public string? Sku { get; set; }

        public string? CategoryName { get; set; }

        public int StockQuantity { get; set; }

        public decimal Price { get; set; }

        public bool IsActive { get; set; }

        public bool IsLowStock { get; set; }
    }
}
