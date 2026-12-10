
namespace LittleNest.Commerce.BLL.DTOs
{
    public class ProductImageDto
    {
        public int ImageId { get; set; }

        public int ProductId { get; set; }

        public string ImageUrl { get; set; } = string.Empty;

        public bool IsPrimary { get; set; }
    }
}
