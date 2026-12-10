
using System.ComponentModel.DataAnnotations;

namespace LittleNest.Commerce.BLL.DTOs
{
    public class UpdateStockDto
    {
        [Range(1, int.MaxValue)]
        public int ProductId { get; set; }

        [Range(0, int.MaxValue)]
        public int StockQuantity { get; set; }
    }
}
