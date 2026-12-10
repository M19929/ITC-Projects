
using System.ComponentModel.DataAnnotations;

namespace LittleNest.Commerce.Web.ViewModels
{
    public class AddToCartViewModel
    {
        [Required]
        [Range(1, int.MaxValue)]
        public int UserId { get; set; }

        [Required]
        [Range(1, int.MaxValue)]
        public int ProductId { get; set; }

        [Required]
        [Range(1, 1000)]
        public int Quantity { get; set; } = 1;
    }
}
