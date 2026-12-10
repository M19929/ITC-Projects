using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Entities;
using LittleNest.Identity.DAL.Enums;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Identity.BLL.Services;

public interface IAuthService
{
    Task<ServiceResult<AuthenticatedUserDto>> RegisterAsync(RegisterUserDto dto, CancellationToken cancellationToken = default);
    Task<ServiceResult<AuthenticatedUserDto>> LoginAsync(LoginDto dto, CancellationToken cancellationToken = default);
}

public class AuthService : IAuthService
{
    private readonly AppDbContext _db;
    private readonly IPasswordHasher<User> _passwordHasher;

    public AuthService(AppDbContext db, IPasswordHasher<User> passwordHasher)
    {
        _db = db;
        _passwordHasher = passwordHasher;
    }

    public async Task<ServiceResult<AuthenticatedUserDto>> RegisterAsync(RegisterUserDto dto, CancellationToken cancellationToken = default)
    {
        var fullNameError = InputValidation.RequiredText(dto.FullName, "Full name", 150);
        if (fullNameError != null)
        {
            return ServiceResult<AuthenticatedUserDto>.Fail(fullNameError);
        }

        var emailError = InputValidation.Email(dto.Email);
        if (emailError != null)
        {
            return ServiceResult<AuthenticatedUserDto>.Fail(emailError);
        }

        var phoneError = InputValidation.OptionalText(dto.Phone, "Phone", 20);
        if (phoneError != null)
        {
            return ServiceResult<AuthenticatedUserDto>.Fail(phoneError);
        }

        var passwordError = InputValidation.Password(dto.Password);
        if (passwordError != null)
        {
            return ServiceResult<AuthenticatedUserDto>.Fail(passwordError);
        }

        var email = dto.Email.Trim();
        if (await EmailExistsAsync(email, null, cancellationToken))
        {
            return ServiceResult<AuthenticatedUserDto>.Conflict("An account with this email already exists.");
        }

        var user = new User
        {
            FullName = dto.FullName.Trim(),
            Email = email,
            Phone = NormalizeOptional(dto.Phone),
            Role = UserRole.Customer,
            CreatedAt = DateTime.UtcNow
        };
        user.PasswordHash = _passwordHasher.HashPassword(user, dto.Password);

        _db.Users.Add(user);
        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return ServiceResult<AuthenticatedUserDto>.Conflict("An account with this email already exists.");
        }

        return ServiceResult<AuthenticatedUserDto>.Ok(ToAuthenticated(user));
    }

    public async Task<ServiceResult<AuthenticatedUserDto>> LoginAsync(LoginDto dto, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.Email) || string.IsNullOrEmpty(dto.Password))
        {
            return ServiceResult<AuthenticatedUserDto>.Fail("Invalid email or password.");
        }

        var email = dto.Email.Trim().ToLower();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email, cancellationToken);
        if (user == null)
        {
            return ServiceResult<AuthenticatedUserDto>.Fail("Invalid email or password.");
        }

        var verification = _passwordHasher.VerifyHashedPassword(user, user.PasswordHash, dto.Password);
        if (verification == PasswordVerificationResult.Failed)
        {
            return ServiceResult<AuthenticatedUserDto>.Fail("Invalid email or password.");
        }

        if (verification == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = _passwordHasher.HashPassword(user, dto.Password);
            await _db.SaveChangesAsync(cancellationToken);
        }

        return ServiceResult<AuthenticatedUserDto>.Ok(ToAuthenticated(user));
    }

    private async Task<bool> EmailExistsAsync(string email, int? exceptUserId, CancellationToken cancellationToken)
    {
        var normalized = email.ToLower();
        return await _db.Users.AnyAsync(
            u => u.Email.ToLower() == normalized && (exceptUserId == null || u.UserID != exceptUserId),
            cancellationToken);
    }

    private static AuthenticatedUserDto ToAuthenticated(User user) => new()
    {
        UserID = user.UserID,
        FullName = user.FullName,
        Email = user.Email,
        Role = user.Role
    };

    internal static string? NormalizeOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
