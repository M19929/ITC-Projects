using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Services
{
    public class AddressService : IAddressService
    {
        private readonly IAddressRepository _addressRepository;

        public AddressService(IAddressRepository addressRepository)
        {
            _addressRepository = addressRepository;
        }

        public async Task<List<AddressDto>> GetUserAddressesAsync(int userId)
        {
            if (userId <= 0)
                return new List<AddressDto>();

            var addresses = await _addressRepository.GetByUserIdAsync(userId);

            return addresses.Select(a => new AddressDto
            {
                AddressId = a.AddressId,
                UserId = a.UserId,
                City = a.City,
                Street = a.Street,
                BuildingNumber = a.BuildingNumber,
                ApartmentNumber = a.ApartmentNumber,
                PostalCode = a.PostalCode
            }).ToList();
        }
    }
}