using System.Security.Cryptography;
using System.Text;
using LittleNest.Shared.Configuration;
using Microsoft.Extensions.Caching.Memory;

namespace LittleNest.Shared.Auth;

/// <summary>
/// Brute-force protection for password logins (JSON API and legacy MVC form).
/// After <see cref="LittleNestSettings.LoginMaxFailures"/> failed attempts for the same email from the same
/// client IP within 15 minutes, further attempts are refused with 429 for 15 minutes — even with the right
/// password — so guessing is impractical while other users and other devices are unaffected.
/// A successful login clears the counter. Keys are hashed, so emails never sit in memory in clear text.
/// In-memory per instance; behind a load balancer use a shared store (e.g. Redis) instead.
/// </summary>
public sealed class LoginThrottle
{
    public static readonly TimeSpan Window = TimeSpan.FromMinutes(15);

    private readonly IMemoryCache _cache;
    private readonly int _maxFailures;

    public LoginThrottle(IMemoryCache cache, LittleNestSettings settings)
    {
        _cache = cache;
        _maxFailures = settings.LoginMaxFailures;
    }

    private sealed class Entry
    {
        public int Failures;
        public DateTimeOffset LockedUntil;
    }

    private static string Key(string? email, string? ip)
    {
        var raw = $"{(email ?? string.Empty).Trim().ToLowerInvariant()}|{ip ?? "unknown"}";
        return "login:" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
    }

    /// <summary>True while the email+IP pair is locked; <paramref name="retryAfter"/> is the time left.</summary>
    public bool IsLocked(string? email, string? ip, out TimeSpan retryAfter)
    {
        retryAfter = TimeSpan.Zero;
        if (_cache.TryGetValue(Key(email, ip), out Entry? entry) && entry!.LockedUntil > DateTimeOffset.UtcNow)
        {
            retryAfter = entry.LockedUntil - DateTimeOffset.UtcNow;
            return true;
        }

        return false;
    }

    public void RecordFailure(string? email, string? ip)
    {
        var key = Key(email, ip);
        var entry = _cache.GetOrCreate(key, e =>
        {
            e.AbsoluteExpirationRelativeToNow = Window * 2;
            return new Entry();
        })!;
        lock (entry)
        {
            entry.Failures++;
            if (entry.Failures >= _maxFailures)
            {
                entry.LockedUntil = DateTimeOffset.UtcNow.Add(Window);
            }
        }
    }

    public void Reset(string? email, string? ip) => _cache.Remove(Key(email, ip));
}
