using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface IAddressRepository
    {
        Task<List<Address>> GetByUserIdAsync(int userId);
    }
}