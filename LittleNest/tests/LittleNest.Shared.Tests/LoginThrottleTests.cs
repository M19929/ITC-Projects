using LittleNest.Shared.Auth;
using LittleNest.Shared.Configuration;
using Microsoft.Extensions.Caching.Memory;
using Xunit;

namespace LittleNest.Shared.Tests;

public sealed class LoginThrottleTests
{
    private static LoginThrottle Create(int maxFailures = 5)
    {
        var env = TestEnv.Valid();
        env["LITTLENEST_LOGIN_MAX_FAILURES"] = maxFailures.ToString();
        var settings = LittleNestSettings.Load(LittleNestService.Identity, TestEnv.Getter(env));
        return new LoginThrottle(new MemoryCache(new MemoryCacheOptions()), settings);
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
