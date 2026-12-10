
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http;

namespace LittleNest.Commerce.Web.ViewModels
{
    public class ProductImageViewModel
    {
        public int ProductId { get; set; }

        [Required(ErrorMessage = "Please select an image.")]
        public IFormFile? ImageFile { get; set; }

        public bool IsPrimary { get; set; }
    }
}
