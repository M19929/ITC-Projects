
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc.Rendering;

namespace LittleNest.Commerce.Web.ViewModels
{
    public class CheckoutViewModel
    {
        [Required]
        [Range(1, int.MaxValue)]
        public int UserId { get; set; }

        [Required]
        [Range(1, int.MaxValue)]
        public int AddressId { get; set; }

        [Required]
        public string PaymentMethod { get; set; } = "CashOnDelivery";

        public List<SelectListItem> Addresses { get; set; } = new();
    }
}
