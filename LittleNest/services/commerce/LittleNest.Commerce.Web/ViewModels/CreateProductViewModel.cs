
using Microsoft.AspNetCore.Mvc.Rendering;
using System.ComponentModel.DataAnnotations;

namespace LittleNest.Commerce.Web.ViewModels
{
    public class CreateProductViewModel
    {
        [Required]
        [StringLength(200)]
        public string ProductName { get; set; } = string.Empty;

        public string? Description { get; set; }

        [Range(0.01, double.MaxValue)]
        public decimal Price { get; set; }

        [Range(0, int.MaxValue)]
        public int StockQuantity { get; set; }

        public string? Sku { get; set; }

        [Range(0, int.MaxValue)]
        public int? MinAgeMonths { get; set; }

        [Range(0, int.MaxValue)]
        public int? MaxAgeMonths { get; set; }

        [Required]
        [Range(1, int.MaxValue, ErrorMessage = "Please select a category.")]
        public int CategoryId { get; set; }
        [Range(1, int.MaxValue, ErrorMessage = "Seller ID must be greater than zero.")]
        public int SellerId { get; set; }

        public List<SelectListItem> Categories { get; set; } = new();
    }
}
