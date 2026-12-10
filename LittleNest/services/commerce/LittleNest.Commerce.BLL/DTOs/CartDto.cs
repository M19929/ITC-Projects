
namespace LittleNest.Commerce.BLL.DTOs
{
    public class CartDto
    {
        public int CartId { get; set; }

        public int UserId { get; set; }

        public List<CartItemDto> Items { get; set; } = new();

        public decimal TotalAmount => Items.Sum(item => item.Subtotal);

        public int TotalItems => Items.Sum(item => item.Quantity);
    }
}
