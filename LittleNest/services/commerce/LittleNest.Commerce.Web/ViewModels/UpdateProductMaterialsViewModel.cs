
using System.ComponentModel.DataAnnotations;

namespace LittleNest.Commerce.Web.ViewModels
{
    public class UpdateProductMaterialsViewModel
    {
        [Range(1, int.MaxValue)]
        public int ProductId { get; set; }

        public List<ProductMaterialInputViewModel> Materials { get; set; }
            = new();
    }

    public class ProductMaterialInputViewModel
    {
        public int MaterialId { get; set; }

        public string MaterialName { get; set; } = string.Empty;

        [Range(0, 100)]
        public decimal Percentage { get; set; }

        public bool IsSelected { get; set; }
    }
}
