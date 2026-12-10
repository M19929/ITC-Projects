using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Commerce.DAL.Repositories
{
    public class AddressRepository : IAddressRepository
    {
        private readonly LittleNestDbContext _context;

        public AddressRepository(LittleNestDbContext context)
        {
            _context = context;
        }

        public async Task<List<Address>> GetByUserIdAsync(int userId)
        {
            return await _context.Addresses
                .AsNoTracking()
                .Where(a => a.UserId == userId)
                .OrderBy(a => a.AddressId)
                .ToListAsync();
        }
    }
}