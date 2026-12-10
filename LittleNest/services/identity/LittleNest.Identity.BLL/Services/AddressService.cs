using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Identity.BLL.Services;

public interface IAddressService
{
    Task<IReadOnlyList<AddressDto>> ListAsync(int userId, CancellationToken cancellationToken = default);
    Task<AddressDto?> GetAsync(int userId, int addressId, CancellationToken cancellationToken = default);
    Task<ServiceResult<AddressDto>> CreateAsync(int userId, AddressWriteDto dto, CancellationToken cancellationToken = default);
    Task<ServiceResult> UpdateAsync(int userId, int addressId, AddressWriteDto dto, CancellationToken cancellationToken = default);
    Task<ServiceResult> DeleteAsync(int userId, int addressId, CancellationToken cancellationToken = default);
}

public class AddressService : IAddressService
{
    private readonly AppDbContext _db;

    public AddressService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<AddressDto>> ListAsync(int userId, CancellationToken cancellationToken = default)
    {
        var addresses = await _db.Addresses.AsNoTracking()
            .Where(a => a.UserID == userId)
            .OrderBy(a => a.City)
            .ThenBy(a => a.Street)
            .ToListAsync(cancellationToken);

        var usedIds = await _db.Orders.AsNoTracking()
            .Where(o => o.UserID == userId)
            .Select(o => o.AddressID)
            .Distinct()
            .ToListAsync(cancellationToken);
        var used = usedIds.ToHashSet();

        return addresses.Select(a => Map(a, used.Contains(a.AddressID))).ToList();
    }

    public async Task<AddressDto?> GetAsync(int userId, int addressId, CancellationToken cancellationToken = default)
    {
        var address = await _db.Addresses.AsNoTracking()
            .FirstOrDefaultAsync(a => a.AddressID == addressId && a.UserID == userId, cancellationToken);
        if (address == null)
        {
            return null;
        }

        var used = await _db.Orders.AnyAsync(o => o.AddressID == addressId, cancellationToken);
        return Map(address, used);
    }

    public async Task<ServiceResult<AddressDto>> CreateAsync(int userId, AddressWriteDto dto, CancellationToken cancellationToken = default)
    {
        var error = Validate(dto);
        if (error != null)
        {
            return ServiceResult<AddressDto>.Fail(error);
        }

        var ownsUser = await _db.Users.AnyAsync(u => u.UserID == userId, cancellationToken);
        if (!ownsUser)
        {
            return ServiceResult<AddressDto>.NotFound("Account not found.");
        }

        var address = new Address { UserID = userId };
        Apply(address, dto);
        _db.Addresses.Add(address);
        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult<AddressDto>.Ok(Map(address, false));
    }

    public async Task<ServiceResult> UpdateAsync(int userId, int addressId, AddressWriteDto dto, CancellationToken cancellationToken = default)
    {
        var error = Validate(dto);
        if (error != null)
        {
            return ServiceResult.Fail(error);
        }

        var address = await _db.Addresses.FirstOrDefaultAsync(
            a => a.AddressID == addressId && a.UserID == userId,
            cancellationToken);
        if (address == null)
        {
            return ServiceResult.NotFound("Address not found.");
        }

        Apply(address, dto);
        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }

    public async Task<ServiceResult> DeleteAsync(int userId, int addressId, CancellationToken cancellationToken = default)
    {
        var address = await _db.Addresses.FirstOrDefaultAsync(
            a => a.AddressID == addressId && a.UserID == userId,
            cancellationToken);
        if (address == null)
        {
            return ServiceResult.NotFound("Address not found.");
        }

        var usedByOrder = await _db.Orders.AnyAsync(o => o.AddressID == addressId, cancellationToken);
        if (usedByOrder)
        {
            return ServiceResult.Conflict("This address is used by an order and cannot be deleted.");
        }

        _db.Addresses.Remove(address);
        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }

    private static string? Validate(AddressWriteDto dto)
    {
        return InputValidation.RequiredText(dto.City, "City", 100)
            ?? InputValidation.RequiredText(dto.Street, "Street", 150)
            ?? InputValidation.RequiredText(dto.BuildingNumber, "Building number", 20)
            ?? InputValidation.OptionalText(dto.ApartmentNumber, "Apartment number", 20)
            ?? InputValidation.OptionalText(dto.PostalCode, "Postal code", 20);
    }

    private static void Apply(Address address, AddressWriteDto dto)
    {
        address.City = dto.City.Trim();
        address.Street = dto.Street.Trim();
        address.BuildingNumber = dto.BuildingNumber.Trim();
        address.ApartmentNumber = AuthService.NormalizeOptional(dto.ApartmentNumber);
        address.PostalCode = AuthService.NormalizeOptional(dto.PostalCode);
    }

    private static AddressDto Map(Address address, bool isUsedByOrder) => new()
    {
        AddressID = address.AddressID,
        City = address.City,
        Street = address.Street,
        BuildingNumber = address.BuildingNumber ?? string.Empty,
        ApartmentNumber = address.ApartmentNumber,
        PostalCode = address.PostalCode,
        IsUsedByOrder = isUsedByOrder
    };
}
