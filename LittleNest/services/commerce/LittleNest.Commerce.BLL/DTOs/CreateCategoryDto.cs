
using System.ComponentModel.DataAnnotations;

namespace LittleNest.Commerce.BLL.DTOs
{
    public class CreateCategoryDto
    {
        [Required(ErrorMessage = "Category name is required.")]
        [StringLength(100, MinimumLength = 2)]
        public string CategoryName { get; set; } = string.Empty;

        [StringLength(500)]
        public string? Description { get; set; }

        [Range(1, int.MaxValue, ErrorMessage = "Invalid parent category.")]
        public int? ParentCategoryId { get; set; }
    }
}
