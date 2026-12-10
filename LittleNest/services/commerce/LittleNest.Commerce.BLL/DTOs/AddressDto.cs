namespace LittleNest.Commerce.BLL.DTOs
{
    public class AddressDto
    {
        public int AddressId { get; set; }

        public int UserId { get; set; }

        public string City { get; set; } = string.Empty;

        public string Street { get; set; } = string.Empty;

        public string? BuildingNumber { get; set; }

        public string? ApartmentNumber { get; set; }

        public string? PostalCode { get; set; }
    }
}