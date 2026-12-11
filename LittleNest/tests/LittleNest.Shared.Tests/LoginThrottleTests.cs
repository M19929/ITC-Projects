using LittleNest.Shared.Auth;
using LittleNest.Shared.Configuration;
using Microsoft.Extensions.Caching.Memory;
using Xunit;

namespace LittleNest.Shared.Tests;

public sealed class LoginThrottleTests
{
    private static LoginThrottle Create(int maxFailures = 5, TimeProvider? clock = null)
    {
        var env = TestEnv.Valid();
        env["LITTLENEST_LOGIN_MAX_FAILURES"] = maxFailures.ToString();
        var settings = LittleNestSettings.Load(LittleNestService.Identity, TestEnv.Getter(env));
        return new LoginThrottle(new MemoryCache(new MemoryCacheOptions()), settings, clock);
    }

    private sealed class ManualClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    /// <summary>
    /// Reproduces the race: the old check (IsLocked) and the count (RecordFailure) were separate steps around
    /// the slow password check, so 50 parallel wrong passwords were all verified before the 5th failure locked.
    /// </summary>
    [Fact]
    public async Task Parallel_attempts_never_exceed_the_limit()
    {
        var throttle = Create(5);
        using var start = new ManualResetEventSlim();
        var tasks = Enumerable.Range(0, 50).Select(attempt => Task.Run(() =>
        {
            start.Wait();
            if (!throttle.TryBeginAttempt("victim@example.com", "10.0.0.9", out _))
            {
                return false;
            }

            Thread.Sleep(20); // the password hash check
            throttle.RecordFailure("victim@example.com", "10.0.0.9");
            return true;
        })).ToArray();
        start.Set();
        var verified = (await Task.WhenAll(tasks)).Count(ok => ok);

        Assert.Equal(5, verified);
        Assert.True(throttle.IsLocked("victim@example.com", "10.0.0.9", out _));
        Assert.False(throttle.TryBeginAttempt("victim@example.com", "10.0.0.9", out var retryAfter));
        Assert.InRange(retryAfter, TimeSpan.FromMinutes(14), LoginThrottle.Window);
    }

    [Fact]
    public void Attempts_in_progress_count_against_the_limit_until_they_finish()
    {
        var throttle = Create(2);
        Assert.True(throttle.TryBeginAttempt("a@example.com", "ip", out _));
        Assert.True(throttle.TryBeginAttempt("a@example.com", "ip", out _));
        Assert.False(throttle.TryBeginAttempt("a@example.com", "ip", out var busy));
        Assert.True(busy > TimeSpan.Zero);

        throttle.Release("a@example.com", "ip"); // e.g. the database was down: not a failed guess
        Assert.True(throttle.TryBeginAttempt("a@example.com", "ip", out _));
        Assert.False(throttle.IsLocked("a@example.com", "ip", out _));
    }

    [Fact]
    public void An_account_is_locked_when_guesses_come_from_many_addresses()
    {
        var throttle = Create(3);
        var accountLimit = 3 * LoginThrottle.AccountLimitFactor;
        for (var i = 0; i < accountLimit - 1; i++)
        {
            Assert.True(throttle.TryBeginAttempt("victim@example.com", $"10.0.1.{i}", out _));
            throttle.RecordFailure("victim@example.com", $"10.0.1.{i}");
        }

        Assert.False(throttle.IsLocked("victim@example.com", "10.0.2.1", out _));
        Assert.True(throttle.TryBeginAttempt("victim@example.com", "10.0.2.1", out _));
        throttle.RecordFailure("victim@example.com", "10.0.2.1");

        Assert.True(throttle.IsLocked("victim@example.com", "10.0.3.1", out _));
        Assert.False(throttle.TryBeginAttempt("victim@example.com", "10.0.3.1", out _));
        Assert.False(throttle.IsLocked("someone@example.com", "10.0.3.1", out _));
    }

    [Fact]
    public void After_the_lock_expires_one_more_wrong_password_locks_again()
    {
        var clock = new ManualClock();
        var throttle = Create(3, clock);
        for (var i = 0; i < 3; i++)
        {
            Assert.True(throttle.TryBeginAttempt("a@example.com", "ip", out _));
            throttle.RecordFailure("a@example.com", "ip");
        }

        Assert.False(throttle.TryBeginAttempt("a@example.com", "ip", out _));
        clock.Now += LoginThrottle.Window + TimeSpan.FromSeconds(1);

        Assert.True(throttle.TryBeginAttempt("a@example.com", "ip", out _));
        Assert.False(throttle.TryBeginAttempt("a@example.com", "ip", out _)); // only one try after a lock
        throttle.RecordFailure("a@example.com", "ip");
        Assert.True(throttle.IsLocked("a@example.com", "ip", out _));
    }

    [Fact]
    public void Locks_after_max_failures_for_the_same_email_and_ip()
    {
        var throttle = Create(3);
        for (var i = 0; i < 2; i++)
        {
            throttle.RecordFailure("Mona@Example.com", "10.0.0.1");
        }

        Assert.False(throttle.IsLocked("mona@example.com", "10.0.0.1", out _));
        throttle.RecordFailure(" mona@example.com ", "10.0.0.1");
        Assert.True(throttle.IsLocked("MONA@example.com", "10.0.0.1", out var retryAfter));
        Assert.InRange(retryAfter, TimeSpan.FromMinutes(14), LoginThrottle.Window);
    }

    [Fact]
    public void Other_accounts_and_other_addresses_are_not_affected()
    {
        var throttle = Create(3);
        for (var i = 0; i < 3; i++)
        {
            throttle.RecordFailure("victim@example.com", "10.0.0.1");
        }

        Assert.True(throttle.IsLocked("victim@example.com", "10.0.0.1", out _));
        Assert.False(throttle.IsLocked("victim@example.com", "10.0.0.2", out _));
        Assert.False(throttle.IsLocked("someone@example.com", "10.0.0.1", out _));
    }

    [Fact]
    public void A_successful_login_resets_the_counter()
    {
        var throttle = Create(3);
        throttle.RecordFailure("a@example.com", "ip");
        throttle.RecordFailure("a@example.com", "ip");
        throttle.Reset("a@example.com", "ip");
        throttle.RecordFailure("a@example.com", "ip");
        throttle.RecordFailure("a@example.com", "ip");
        Assert.False(throttle.IsLocked("a@example.com", "ip", out _));
    }
}
