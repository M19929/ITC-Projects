
using System.ComponentModel.DataAnnotations;

namespace LittleNest.Commerce.BLL.DTOs
{
    public class CheckoutDto
    {
        [Range(1, int.MaxValue)]
        public int UserId { get; set; }

        [Range(1, int.MaxValue)]
        public int AddressId { get; set; }

        [Required]
        [StringLength(50)]
        public string PaymentMethod { get; set; } = string.Empty;
    }
}
