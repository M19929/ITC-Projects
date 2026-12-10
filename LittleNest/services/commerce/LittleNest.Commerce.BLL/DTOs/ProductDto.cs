
namespace LittleNest.Commerce.BLL.DTOs
{
    public class ProductDto
    {
        public int ProductId { get; set; }

        public string ProductName { get; set; } = string.Empty;

        public string? Description { get; set; }

        public decimal Price { get; set; }

        public int StockQuantity { get; set; }

        public string? Sku { get; set; }

        public bool IsActive { get; set; }

        public int? MinAgeMonths { get; set; }

        public int? MaxAgeMonths { get; set; }

        public int CategoryId { get; set; }

        public string? CategoryName { get; set; }

        public int SellerId { get; set; }

        public string? StoreName { get; set; }

        public List<string> ImageUrls { get; set; } = new();
    }
}
