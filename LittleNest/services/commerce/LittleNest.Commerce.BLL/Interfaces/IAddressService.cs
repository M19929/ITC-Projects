using LittleNest.Commerce.BLL.DTOs;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface IAddressService
    {
        Task<List<AddressDto>> GetUserAddressesAsync(int userId);
    }
}