
using System.ComponentModel.DataAnnotations;

namespace LittleNest.Commerce.Web.ViewModels
{
    public class UpdateProductViewModel
    {
        public int ProductId { get; set; }

        [Required]
        [StringLength(200)]
        public string ProductName { get; set; } = string.Empty;

        public string? Description { get; set; }

        [Range(0.01, double.MaxValue)]
        public decimal Price { get; set; }

        [Range(0, int.MaxValue)]
        public int StockQuantity { get; set; }

        public string? Sku { get; set; }

        public bool IsActive { get; set; }

        [Range(0, int.MaxValue)]
        public int? MinAgeMonths { get; set; }

        [Range(0, int.MaxValue)]
        public int? MaxAgeMonths { get; set; }

        [Range(1, int.MaxValue)]
        public int CategoryId { get; set; }
    }
}
