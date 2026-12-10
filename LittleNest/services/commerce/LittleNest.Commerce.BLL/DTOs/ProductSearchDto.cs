namespace LittleNest.Commerce.BLL.DTOs
{
    public class ProductSearchDto
    {
        public string? Keyword { get; set; }
        public int? CategoryId { get; set; }
        public decimal? MinPrice { get; set; }
        public decimal? MaxPrice { get; set; }
        public int? AgeMonths { get; set; }
        public int? MaterialId { get; set; }
        public bool InStockOnly { get; set; }
    }
}