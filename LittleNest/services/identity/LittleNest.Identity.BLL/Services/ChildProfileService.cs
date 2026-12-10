using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Identity.BLL.Services;

public interface IChildProfileService
{
    Task<IReadOnlyList<ChildProfileDto>> ListAsync(int userId, CancellationToken cancellationToken = default);
    Task<ChildProfileDto?> GetAsync(int userId, int childId, CancellationToken cancellationToken = default);
    Task<ServiceResult<ChildProfileDto>> CreateAsync(int userId, ChildProfileWriteDto dto, CancellationToken cancellationToken = default);
    Task<ServiceResult> UpdateAsync(int userId, int childId, ChildProfileWriteDto dto, CancellationToken cancellationToken = default);
    Task<ServiceResult> DeleteAsync(int userId, int childId, CancellationToken cancellationToken = default);
}

public class ChildProfileService : IChildProfileService
{
    private readonly AppDbContext _db;

    public ChildProfileService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<ChildProfileDto>> ListAsync(int userId, CancellationToken cancellationToken = default)
    {
        return await _db.ChildProfiles.AsNoTracking()
            .Where(c => c.UserID == userId)
            .OrderBy(c => c.ChildName)
            .Select(c => new ChildProfileDto
            {
                ChildID = c.ChildID,
                ChildName = c.ChildName,
                DateOfBirth = c.DateOfBirth,
                Gender = c.Gender,
                Interests = c.Interests
            })
            .ToListAsync(cancellationToken);
    }

    public async Task<ChildProfileDto?> GetAsync(int userId, int childId, CancellationToken cancellationToken = default)
    {
        return await _db.ChildProfiles.AsNoTracking()
            .Where(c => c.UserID == userId && c.ChildID == childId)
            .Select(c => new ChildProfileDto
            {
                ChildID = c.ChildID,
                ChildName = c.ChildName,
                DateOfBirth = c.DateOfBirth,
                Gender = c.Gender,
                Interests = c.Interests
            })
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<ServiceResult<ChildProfileDto>> CreateAsync(int userId, ChildProfileWriteDto dto, CancellationToken cancellationToken = default)
    {
        var error = Validate(dto);
        if (error != null)
        {
            return ServiceResult<ChildProfileDto>.Fail(error);
        }

        var ownsUser = await _db.Users.AnyAsync(u => u.UserID == userId, cancellationToken);
        if (!ownsUser)
        {
            return ServiceResult<ChildProfileDto>.NotFound("Account not found.");
        }

        var child = new ChildProfile
        {
            UserID = userId,
            ChildName = dto.ChildName.Trim(),
            DateOfBirth = dto.DateOfBirth.Date,
            Gender = dto.Gender,
            Interests = AuthService.NormalizeOptional(dto.Interests)
        };

        _db.ChildProfiles.Add(child);
        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult<ChildProfileDto>.Ok(Map(child));
    }

    public async Task<ServiceResult> UpdateAsync(int userId, int childId, ChildProfileWriteDto dto, CancellationToken cancellationToken = default)
    {
        var error = Validate(dto);
        if (error != null)
        {
            return ServiceResult.Fail(error);
        }

        var child = await _db.ChildProfiles.FirstOrDefaultAsync(
            c => c.ChildID == childId && c.UserID == userId,
            cancellationToken);
        if (child == null)
        {
            return ServiceResult.NotFound("Child profile not found.");
        }

        child.ChildName = dto.ChildName.Trim();
        child.DateOfBirth = dto.DateOfBirth.Date;
        child.Gender = dto.Gender;
        child.Interests = AuthService.NormalizeOptional(dto.Interests);
        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }

    public async Task<ServiceResult> DeleteAsync(int userId, int childId, CancellationToken cancellationToken = default)
    {
        var child = await _db.ChildProfiles.FirstOrDefaultAsync(
            c => c.ChildID == childId && c.UserID == userId,
            cancellationToken);
        if (child == null)
        {
            return ServiceResult.NotFound("Child profile not found.");
        }

        var inUse = await _db.ProductSuitabilityAssessments.AnyAsync(a => a.ChildID == childId, cancellationToken)
            || await _db.Recommendations.AnyAsync(r => r.ChildID == childId, cancellationToken)
            || await _db.AIConversations.AnyAsync(c => c.ChildID == childId, cancellationToken);
        if (inUse)
        {
            return ServiceResult.Conflict("This child profile is used by other records and cannot be deleted.");
        }

        _db.ChildProfiles.Remove(child);
        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }

    private static string? Validate(ChildProfileWriteDto dto)
    {
        return InputValidation.RequiredText(dto.ChildName, "Child name", 100)
            ?? InputValidation.DateOfBirth(dto.DateOfBirth)
            ?? InputValidation.Gender(dto.Gender)
            ?? InputValidation.OptionalText(dto.Interests, "Interests", 500);
    }

    private static ChildProfileDto Map(ChildProfile child) => new()
    {
        ChildID = child.ChildID,
        ChildName = child.ChildName,
        DateOfBirth = child.DateOfBirth,
        Gender = child.Gender,
        Interests = child.Interests
    };
}
