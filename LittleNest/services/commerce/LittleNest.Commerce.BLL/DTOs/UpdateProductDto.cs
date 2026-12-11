
namespace LittleNest.Commerce.BLL.DTOs
{
    public class UpdateProductDto
    {
        public int ProductId { get; set; }

        public string ProductName { get; set; } = string.Empty;

        public string? Description { get; set; }

        public decimal Price { get; set; }

        /// <summary>Null = leave the stock unchanged.</summary>
        public int? StockQuantity { get; set; }

        public string? Sku { get; set; }

        public bool IsActive { get; set; }

        public int? MinAgeMonths { get; set; }

        public int? MaxAgeMonths { get; set; }

        public int CategoryId { get; set; }
    }
}
