using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Entities;
using LittleNest.Identity.DAL.Enums;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace LittleNest.Identity.BLL.Services;

public interface IAdminSeedService
{
    Task SeedAsync(CancellationToken cancellationToken = default);
}

public class AdminSeedService : IAdminSeedService
{
    private readonly AppDbContext _db;
    private readonly IPasswordHasher<User> _passwordHasher;
    private readonly AdminSeedOptions _options;
    private readonly ILogger<AdminSeedService> _logger;

    public AdminSeedService(
        AppDbContext db,
        IPasswordHasher<User> passwordHasher,
        IOptions<AdminSeedOptions> options,
        ILogger<AdminSeedService> logger)
    {
        _db = db;
        _passwordHasher = passwordHasher;
        _options = options.Value;
        _logger = logger;
    }

    public async Task SeedAsync(CancellationToken cancellationToken = default)
    {
        var email = _options.Email?.Trim();
        var password = _options.Password;
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrEmpty(password))
        {
            _logger.LogInformation("Admin seed skipped because LITTLENEST_ADMIN_EMAIL or LITTLENEST_ADMIN_PASSWORD is not set.");
            return;
        }

        var emailError = InputValidation.Email(email);
        var passwordError = InputValidation.Password(password);
        if (password.Contains("CHANGE_ME", StringComparison.Ordinal))
        {
            _logger.LogWarning("Admin seed skipped because LITTLENEST_ADMIN_PASSWORD is still the .env.example placeholder.");
            return;
        }

        if (emailError != null || passwordError != null)
        {
            _logger.LogWarning("Admin seed skipped because the configured admin credentials are not valid.");
            return;
        }

        if (await _db.Users.AnyAsync(u => u.Role == UserRole.Admin, cancellationToken))
        {
            _logger.LogInformation("Admin seed skipped because an admin account already exists.");
            return;
        }

        var normalized = email.ToLower();
        if (await _db.Users.AnyAsync(u => u.Email.ToLower() == normalized, cancellationToken))
        {
            _logger.LogWarning("Admin seed skipped because {Email} already exists and was not changed.", email);
            return;
        }

        var fullName = string.IsNullOrWhiteSpace(_options.FullName) ? "Administrator" : _options.FullName.Trim();
        if (fullName.Length > 150)
        {
            fullName = fullName[..150];
        }

        var admin = new User
        {
            FullName = fullName,
            Email = email,
            Role = UserRole.Admin,
            CreatedAt = DateTime.UtcNow
        };
        admin.PasswordHash = _passwordHasher.HashPassword(admin, password);
        _db.Users.Add(admin);
        await _db.SaveChangesAsync(cancellationToken);
        _logger.LogInformation("Initial admin account created for {Email}.", email);
    }
}
