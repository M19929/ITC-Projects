
using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Entities;
using LittleNest.Identity.DAL.Enums;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Identity.BLL.Services;

public interface ISellerService
{
    Task<SellerStatusDto?> GetForUserAsync(int userId, CancellationToken cancellationToken = default);
    Task<ServiceResult> ApplyAsync(int userId, SellerApplicationDto dto, CancellationToken cancellationToken = default);
    Task<ServiceResult> UpdateStoreAsync(int userId, SellerApplicationDto dto, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<SellerApplicationListItemDto>> ListAsync(CancellationToken cancellationToken = default);
    Task<ServiceResult> ApproveAsync(int sellerId, CancellationToken cancellationToken = default);
    Task<ServiceResult> RejectAsync(int sellerId, CancellationToken cancellationToken = default);
}

public class SellerService : ISellerService
{
    private readonly AppDbContext _db;

    public SellerService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<SellerStatusDto?> GetForUserAsync(int userId, CancellationToken cancellationToken = default)
    {
        return await _db.Sellers.AsNoTracking()
            .Where(s => s.UserID == userId)
            .Select(s => new SellerStatusDto
            {
                SellerID = s.SellerID,
                StoreName = s.StoreName,
                StoreDescription = s.StoreDescription,
                ApprovalStatus = s.ApprovalStatus ?? ApprovalStatus.Pending,
                CreatedAt = s.CreatedAt,
                Role = s.User.Role
            })
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<ServiceResult> ApplyAsync(int userId, SellerApplicationDto dto, CancellationToken cancellationToken = default)
    {
        var error = Validate(dto);
        if (error != null)
        {
            return ServiceResult.Fail(error);
        }

        var user = await _db.Users.Include(u => u.Seller)
            .FirstOrDefaultAsync(u => u.UserID == userId, cancellationToken);

        if (user == null)
        {
            return ServiceResult.NotFound("Account not found.");
        }

        if (user.Role == UserRole.Admin)
        {
            return ServiceResult.Fail("Admin accounts cannot apply to become a seller.");
        }

        if (user.Seller != null && user.Seller.ApprovalStatus == ApprovalStatus.Approved)
        {
            return ServiceResult.Conflict("This account is already an approved seller.");
        }

        if (user.Role == UserRole.Seller && user.Seller == null)
        {
            return ServiceResult.Fail("This account cannot submit a seller application.");
        }

        if (user.Seller == null)
        {
            user.Seller = new Seller
            {
                UserID = user.UserID,
                CreatedAt = DateTime.UtcNow
            };
        }

        user.Seller.StoreName = dto.StoreName.Trim();
        user.Seller.StoreDescription = AuthService.NormalizeOptional(dto.StoreDescription);
        user.Seller.ApprovalStatus = ApprovalStatus.Pending;
        user.Role = UserRole.Customer;

        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }

    public async Task<ServiceResult> UpdateStoreAsync(int userId, SellerApplicationDto dto, CancellationToken cancellationToken = default)
    {
        var error = Validate(dto);
        if (error != null)
        {
            return ServiceResult.Fail(error);
        }

        var seller = await _db.Sellers.Include(s => s.User)
            .FirstOrDefaultAsync(s => s.UserID == userId, cancellationToken);

        if (seller == null || seller.ApprovalStatus != ApprovalStatus.Approved || seller.User.Role != UserRole.Seller)
        {
            return ServiceResult.Forbidden("Only an approved seller can update the store profile.");
        }

        seller.StoreName = dto.StoreName.Trim();
        seller.StoreDescription = AuthService.NormalizeOptional(dto.StoreDescription);

        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }

    public async Task<IReadOnlyList<SellerApplicationListItemDto>> ListAsync(CancellationToken cancellationToken = default)
    {
        var items = await _db.Sellers.AsNoTracking()
            .Select(s => new SellerApplicationListItemDto
            {
                SellerID = s.SellerID,
                UserID = s.UserID,
                FullName = s.User.FullName,
                Email = s.User.Email,
                StoreName = s.StoreName,
                StoreDescription = s.StoreDescription,
                ApprovalStatus = s.ApprovalStatus ?? ApprovalStatus.Pending,
                Role = s.User.Role,
                CreatedAt = s.CreatedAt
            })
            .ToListAsync(cancellationToken);

        return items
            .OrderBy(s => s.ApprovalStatus == ApprovalStatus.Pending ? 0 : 1)
            .ThenByDescending(s => s.CreatedAt)
            .ToList();
    }

    public async Task<ServiceResult> ApproveAsync(int sellerId, CancellationToken cancellationToken = default)
    {
        var seller = await _db.Sellers.Include(s => s.User)
            .FirstOrDefaultAsync(s => s.SellerID == sellerId, cancellationToken);

        if (seller == null)
        {
            return ServiceResult.NotFound("Seller application not found.");
        }

        if (seller.User.Role == UserRole.Admin)
        {
            return ServiceResult.Fail("An admin account cannot be approved as a seller.");
        }

        if (seller.ApprovalStatus != ApprovalStatus.Pending)
        {
            return ServiceResult.Conflict("Only pending applications can be approved.");
        }

        seller.ApprovalStatus = ApprovalStatus.Approved;
        seller.User.Role = UserRole.Seller;

        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }

    public async Task<ServiceResult> RejectAsync(int sellerId, CancellationToken cancellationToken = default)
    {
        var seller = await _db.Sellers.Include(s => s.User)
            .FirstOrDefaultAsync(s => s.SellerID == sellerId, cancellationToken);

        if (seller == null)
        {
            return ServiceResult.NotFound("Seller application not found.");
        }

        if (seller.User.Role == UserRole.Admin)
        {
            return ServiceResult.Fail("An admin account cannot be rejected as a seller.");
        }

        if (seller.ApprovalStatus != ApprovalStatus.Pending)
        {
            return ServiceResult.Conflict("Only pending applications can be rejected.");
        }

        seller.ApprovalStatus = ApprovalStatus.Rejected;
        seller.User.Role = UserRole.Customer;

        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }

    private static string? Validate(SellerApplicationDto dto)
    {
        return InputValidation.RequiredText(dto.StoreName, "Store name", 150)
            ?? InputValidation.OptionalText(dto.StoreDescription, "Store description", 1000);
    }
}
