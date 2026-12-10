namespace LittleNest.Commerce.BLL.DTOs
{
    public class ProductMaterialDto
    {
        public int MaterialId { get; set; }
        public string MaterialName { get; set; } = string.Empty;
        public decimal Percentage { get; set; }
    }
}