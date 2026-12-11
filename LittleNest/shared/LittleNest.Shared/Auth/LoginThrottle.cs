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
/// An account that collects <see cref="AccountLimitFactor"/> times that many failures from any mix of addresses
/// is locked the same way, so spreading guesses over many IPs does not help either.
/// <para>
/// Call <see cref="TryBeginAttempt"/> before checking the password: it reserves the attempt atomically, so
/// attempts still in progress count against the limit and parallel wrong passwords cannot get past it.
/// Then call exactly one of <see cref="RecordFailure"/>, <see cref="Reset"/> (success) or <see cref="Release"/>
/// (the check itself failed, e.g. the database was down).
/// </para>
/// A successful login clears the counters. Keys are hashed, so emails never sit in memory in clear text.
/// In-memory per instance; behind a load balancer use a shared store (e.g. Redis) instead.
/// </summary>
public sealed class LoginThrottle
{
    public static readonly TimeSpan Window = TimeSpan.FromMinutes(15);

    /// <summary>The per-account limit (all addresses together) is this many times the per-address limit.</summary>
    public const int AccountLimitFactor = 4;

    /// <summary>Retry-After when the limit is only reached by attempts still being checked.</summary>
    private static readonly TimeSpan BusyRetryAfter = TimeSpan.FromSeconds(5);

    private readonly IMemoryCache _cache;
    private readonly TimeProvider _clock;
    private readonly int _maxFailures;
    private readonly int _accountMaxFailures;
    private readonly object _gate = new();

    public LoginThrottle(IMemoryCache cache, LittleNestSettings settings, TimeProvider? clock = null)
    {
        _cache = cache;
        _clock = clock ?? TimeProvider.System;
        _maxFailures = settings.LoginMaxFailures;
        _accountMaxFailures = settings.LoginMaxFailures * AccountLimitFactor;
    }

    private sealed class Entry
    {
        public int Failures;
        public int InFlight;
        public DateTimeOffset LockedUntil;
    }

    private static string Normalise(string? email) => (email ?? string.Empty).Trim().ToLowerInvariant();

    private static string Hash(string raw) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));

    private static string PairKey(string? email, string? ip) => "login:" + Hash($"{Normalise(email)}|{ip ?? "unknown"}");

    private static string AccountKey(string? email) => "login-acct:" + Hash(Normalise(email));

    private Entry Get(string key) => _cache.GetOrCreate(key, e =>
    {
        e.SlidingExpiration = Window * 2;
        return new Entry();
    })!;

    /// <summary>True while the email+IP pair or the account is locked; <paramref name="retryAfter"/> is the time left.</summary>
    public bool IsLocked(string? email, string? ip, out TimeSpan retryAfter)
    {
        lock (_gate)
        {
            var now = _clock.GetUtcNow();
            var until = DateTimeOffset.MinValue;
            foreach (var key in new[] { PairKey(email, ip), AccountKey(email) })
            {
                if (_cache.TryGetValue(key, out Entry? entry) && entry!.LockedUntil > until)
                {
                    until = entry.LockedUntil;
                }
            }

            retryAfter = until > now ? until - now : TimeSpan.Zero;
            return until > now;
        }
    }

    /// <summary>
    /// Reserves one password check for this email+IP pair and account. False (with the time to wait) when it is
    /// locked, or when failures plus attempts still in progress already reach the limit.
    /// </summary>
    public bool TryBeginAttempt(string? email, string? ip, out TimeSpan retryAfter)
    {
        lock (_gate)
        {
            var now = _clock.GetUtcNow();
            var pair = Get(PairKey(email, ip));
            var account = Get(AccountKey(email));

            var lockedUntil = pair.LockedUntil > account.LockedUntil ? pair.LockedUntil : account.LockedUntil;
            if (lockedUntil > now)
            {
                retryAfter = lockedUntil - now;
                return false;
            }

            if (!HasRoom(pair, _maxFailures) || !HasRoom(account, _accountMaxFailures))
            {
                retryAfter = BusyRetryAfter;
                return false;
            }

            pair.InFlight++;
            account.InFlight++;
            retryAfter = TimeSpan.Zero;
            return true;
        }
    }

    private static bool HasRoom(Entry entry, int limit)
    {
        if (entry.LockedUntil != default)
        {
            // The lock has run out: allow one more try; another wrong password locks again straight away.
            entry.LockedUntil = default;
            entry.Failures = limit - 1;
        }

        return entry.Failures + entry.InFlight < limit;
    }

    /// <summary>Counts a wrong password (and ends the attempt reserved by <see cref="TryBeginAttempt"/>, if any).</summary>
    public void RecordFailure(string? email, string? ip)
    {
        lock (_gate)
        {
            var now = _clock.GetUtcNow();
            Fail(Get(PairKey(email, ip)), _maxFailures, now);
            Fail(Get(AccountKey(email)), _accountMaxFailures, now);
        }
    }

    private static void Fail(Entry entry, int limit, DateTimeOffset now)
    {
        if (entry.InFlight > 0)
        {
            entry.InFlight--;
        }

        entry.Failures++;
        if (entry.Failures >= limit)
        {
            entry.LockedUntil = now.Add(Window);
        }
    }

    /// <summary>Ends a reserved attempt without counting it (the password could not be checked).</summary>
    public void Release(string? email, string? ip)
    {
        lock (_gate)
        {
            foreach (var key in new[] { PairKey(email, ip), AccountKey(email) })
            {
                if (_cache.TryGetValue(key, out Entry? entry) && entry!.InFlight > 0)
                {
                    entry.InFlight--;
                }
            }
        }
    }

    /// <summary>Successful login: clears the counters for the pair and the account.</summary>
    public void Reset(string? email, string? ip)
    {
        lock (_gate)
        {
            _cache.Remove(PairKey(email, ip));
            _cache.Remove(AccountKey(email));
        }
    }
}
