using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Identity.BLL.Services;

public interface IUserProfileService
{
    Task<UserProfileDto?> GetAsync(int userId, CancellationToken cancellationToken = default);
    Task<ServiceResult> UpdateAsync(int userId, UpdateUserProfileDto dto, CancellationToken cancellationToken = default);
    Task<ServiceResult> ChangePasswordAsync(int userId, ChangePasswordDto dto, CancellationToken cancellationToken = default);

    /// <summary>
    /// The stored password hash, or null when the user no longer exists. Only for deriving session stamps
    /// (a password change ends older sessions); never return it to a client.
    /// </summary>
    Task<string?> GetPasswordHashAsync(int userId, CancellationToken cancellationToken = default);
}

public class UserProfileService : IUserProfileService
{
    private readonly AppDbContext _db;
    private readonly IPasswordHasher<User> _passwordHasher;

    public UserProfileService(AppDbContext db, IPasswordHasher<User> passwordHasher)
    {
        _db = db;
        _passwordHasher = passwordHasher;
    }

    public async Task<string?> GetPasswordHashAsync(int userId, CancellationToken cancellationToken = default) =>
        await _db.Users.AsNoTracking()
            .Where(u => u.UserID == userId)
            .Select(u => u.PasswordHash)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<UserProfileDto?> GetAsync(int userId, CancellationToken cancellationToken = default)
    {
        return await _db.Users.AsNoTracking()
            .Where(u => u.UserID == userId)
            .Select(u => new UserProfileDto
            {
                UserID = u.UserID,
                FullName = u.FullName,
                Email = u.Email,
                Phone = u.Phone,
                Role = u.Role,
                CreatedAt = u.CreatedAt
            })
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<ServiceResult> UpdateAsync(int userId, UpdateUserProfileDto dto, CancellationToken cancellationToken = default)
    {
        var fullNameError = InputValidation.RequiredText(dto.FullName, "Full name", 150);
        if (fullNameError != null)
        {
            return ServiceResult.Fail(fullNameError);
        }

        var emailError = InputValidation.Email(dto.Email);
        if (emailError != null)
        {
            return ServiceResult.Fail(emailError);
        }

        var phoneError = InputValidation.OptionalText(dto.Phone, "Phone", 20);
        if (phoneError != null)
        {
            return ServiceResult.Fail(phoneError);
        }

        var user = await _db.Users.FirstOrDefaultAsync(u => u.UserID == userId, cancellationToken);
        if (user == null)
        {
            return ServiceResult.NotFound("Account not found.");
        }

        var email = dto.Email.Trim();
        var normalized = email.ToLower();
        var emailTaken = await _db.Users.AnyAsync(
            u => u.UserID != userId && u.Email.ToLower() == normalized,
            cancellationToken);
        if (emailTaken)
        {
            return ServiceResult.Conflict("An account with this email already exists.");
        }

        user.FullName = dto.FullName.Trim();
        user.Email = email;
        user.Phone = AuthService.NormalizeOptional(dto.Phone);

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return ServiceResult.Conflict("An account with this email already exists.");
        }

        return ServiceResult.Ok();
    }

    public async Task<ServiceResult> ChangePasswordAsync(int userId, ChangePasswordDto dto, CancellationToken cancellationToken = default)
    {
        var passwordError = InputValidation.Password(dto.NewPassword);
        if (passwordError != null)
        {
            return ServiceResult.Fail(passwordError);
        }

        var user = await _db.Users.FirstOrDefaultAsync(u => u.UserID == userId, cancellationToken);
        if (user == null)
        {
            return ServiceResult.NotFound("Account not found.");
        }

        var verification = _passwordHasher.VerifyHashedPassword(user, user.PasswordHash, dto.CurrentPassword);
        if (verification == PasswordVerificationResult.Failed)
        {
            return ServiceResult.Fail("Current password is incorrect.");
        }

        user.PasswordHash = _passwordHasher.HashPassword(user, dto.NewPassword);
        await _db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Ok();
    }
}
