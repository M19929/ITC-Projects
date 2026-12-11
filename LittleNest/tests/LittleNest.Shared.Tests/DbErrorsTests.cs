using LittleNest.Shared.Errors;

namespace LittleNest.Shared.Tests;

public class DbErrorsTests
{
    // Same type name and property as Microsoft.Data.SqlClient.SqlException, which is what the handler looks for.
    private sealed class SqlException(int number) : Exception("sql") { public int Number { get; } = number; }

    [Theory]
    [InlineData(547)]
    [InlineData(2601)]
    [InlineData(2627)]
    public void Check_foreign_key_and_unique_violations_are_conflicts(int number) =>
        Assert.True(DbErrors.IsConstraintViolation(new InvalidOperationException("save failed", new SqlException(number))));

    [Fact]
    public void Other_database_errors_are_not_conflicts()
    {
        Assert.False(DbErrors.IsConstraintViolation(new SqlException(1205)));
        Assert.False(DbErrors.IsConstraintViolation(new InvalidOperationException("x")));
        Assert.False(DbErrors.IsConstraintViolation(null));
    }

    // Same type name as Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException.
    private sealed class DbUpdateConcurrencyException() : Exception("0 rows affected");

    [Theory]
    [InlineData(1205)] // chosen as deadlock victim
    [InlineData(1222)] // lock request timeout
    public void Deadlocks_and_lock_timeouts_are_retryable_conflicts(int number)
    {
        Assert.True(DbErrors.IsConcurrencyConflict(new InvalidOperationException("save failed", new SqlException(number))));
        Assert.False(DbErrors.IsConstraintViolation(new SqlException(number)));
    }

    [Fact]
    public void Optimistic_concurrency_failures_are_retryable_conflicts()
    {
        Assert.True(DbErrors.IsConcurrencyConflict(new DbUpdateConcurrencyException()));
        Assert.False(DbErrors.IsConcurrencyConflict(new SqlException(547)));
        Assert.False(DbErrors.IsConcurrencyConflict(new InvalidOperationException("x")));
        Assert.False(DbErrors.IsConcurrencyConflict(null));
    }
}
