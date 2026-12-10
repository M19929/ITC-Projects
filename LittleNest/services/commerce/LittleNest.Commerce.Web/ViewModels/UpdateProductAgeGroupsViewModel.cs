
using System.ComponentModel.DataAnnotations;

namespace LittleNest.Commerce.Web.ViewModels
{
    public class UpdateProductAgeGroupsViewModel
    {
        [Range(1, int.MaxValue)]
        public int ProductId { get; set; }

        public List<ProductAgeGroupInputViewModel> AgeGroups { get; set; }
            = new();
    }

    public class ProductAgeGroupInputViewModel
    {
        public int AgeGroupId { get; set; }

        public string GroupName { get; set; } = string.Empty;

        public int MinAgeMonths { get; set; }

        public int MaxAgeMonths { get; set; }

        public bool IsSelected { get; set; }
    }
}
