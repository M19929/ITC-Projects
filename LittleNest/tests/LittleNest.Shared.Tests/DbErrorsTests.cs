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
}
