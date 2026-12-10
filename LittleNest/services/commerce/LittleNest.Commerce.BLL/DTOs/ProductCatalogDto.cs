namespace LittleNest.Commerce.BLL.DTOs
{
    public class ProductCatalogDto
    {
        public int ProductId { get; set; }

        public List<ProductMaterialDto> Materials { get; set; } = new();

        public List<int> AgeGroupIds { get; set; } = new();
    }
}