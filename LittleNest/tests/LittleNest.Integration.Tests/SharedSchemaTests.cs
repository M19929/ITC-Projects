using System.Collections;
using LittleNest.Commerce.DAL.Data;
using LittleNest.Identity.DAL.Data;
using LittleNest.Shared.Configuration;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Xunit.Abstractions;

namespace LittleNest.Integration.Tests;

/// <summary>
/// Both services share LittleNestDB. Commerce owns the schema (EF migrations); Identity maps the same
/// tables with its own hand-written model. These tests run against the real, migrated database
/// (LITTLENEST_DB_CONNECTION from .env) and fail if the two models drift apart.
/// </summary>
public sealed class SharedSchemaTests
{
    private readonly ITestOutputHelper _output;
    private static readonly string Connection = LoadConnection();

    public SharedSchemaTests(ITestOutputHelper output) => _output = output;

    private static string LoadConnection()
    {
        DotEnv.Load();
        return Environment.GetEnvironmentVariable("LITTLENEST_DB_CONNECTION")
               ?? throw new InvalidOperationException("LITTLENEST_DB_CONNECTION is not set (create .env from .env.example).");
    }

    private static AppDbContext Identity() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(Connection).Options);

    private static LittleNestDbContext Commerce() =>
        new(new DbContextOptionsBuilder<LittleNestDbContext>().UseSqlServer(Connection).Options);

    private sealed record DbColumn(string Table, string Column, string Type, bool Nullable, int? MaxLength, int? Precision, int? Scale, bool HasDefault, bool IsIdentity);

    private static async Task<Dictionary<(string, string), DbColumn>> ReadColumnsAsync()
    {
        const string sql = """
            SELECT c.TABLE_NAME, c.COLUMN_NAME, c.DATA_TYPE, c.IS_NULLABLE, c.CHARACTER_MAXIMUM_LENGTH,
                   c.NUMERIC_PRECISION, c.NUMERIC_SCALE, CASE WHEN c.COLUMN_DEFAULT IS NULL THEN 0 ELSE 1 END,
                   COLUMNPROPERTY(OBJECT_ID(c.TABLE_SCHEMA + '.' + c.TABLE_NAME), c.COLUMN_NAME, 'IsIdentity')
            FROM INFORMATION_SCHEMA.COLUMNS c WHERE c.TABLE_SCHEMA = 'dbo'
            """;
        var result = new Dictionary<(string, string), DbColumn>();
        await using var conn = new SqlConnection(Connection);
        await conn.OpenAsync();
        await using var cmd = new SqlCommand(sql, conn);
        await using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            var col = new DbColumn(reader.GetString(0), reader.GetString(1), reader.GetString(2), reader.GetString(3) == "YES",
                reader.IsDBNull(4) ? null : reader.GetInt32(4),
                reader.IsDBNull(5) ? null : reader.GetByte(5),
                reader.IsDBNull(6) ? null : reader.GetInt32(6),
                reader.GetInt32(7) == 1, !reader.IsDBNull(8) && reader.GetInt32(8) == 1);
            result[(col.Table.ToLowerInvariant(), col.Column.ToLowerInvariant())] = col;
        }
        return result;
    }

    [Fact]
    public async Task Commerce_migrations_are_applied_and_match_the_model()
    {
        await using var db = Commerce();
        Assert.Empty(await db.Database.GetPendingMigrationsAsync());
        Assert.False(db.Database.HasPendingModelChanges(), "LittleNestDbContext changed without a migration: run dotnet ef migrations add.");
        _output.WriteLine($"Applied migrations: {string.Join(", ", await db.Database.GetAppliedMigrationsAsync())}");
    }

    [Fact]
    public async Task Every_identity_entity_maps_to_a_compatible_table_and_columns()
    {
        var columns = await ReadColumnsAsync();
        await using var db = Identity();
        var problems = new List<string>();
        var checkedColumns = 0;

        foreach (var entity in db.Model.GetEntityTypes())
        {
            var table = entity.GetTableName()!;
            var store = StoreObjectIdentifier.Table(table, entity.GetSchema());
            if (!columns.Keys.Any(k => k.Item1 == table.ToLowerInvariant()))
            {
                problems.Add($"{entity.ClrType.Name}: table '{table}' does not exist");
                continue;
            }

            foreach (var property in entity.GetProperties())
            {
                var name = property.GetColumnName(store)!;
                if (!columns.TryGetValue((table.ToLowerInvariant(), name.ToLowerInvariant()), out var col))
                {
                    problems.Add($"{table}.{name}: column does not exist");
                    continue;
                }

                checkedColumns++;
                // Reading: a NULL in the DB cannot be materialized into a non-nullable property.
                if (col.Nullable && !property.IsNullable)
                {
                    problems.Add($"{table}.{name}: DB allows NULL but {entity.ClrType.Name}.{property.Name} is non-nullable (read would throw)");
                }

                // Writing: Identity may write a longer string than the column holds (truncation error).
                var maxLength = property.GetMaxLength();
                if (col.MaxLength is > 0 && (maxLength == null || maxLength > col.MaxLength))
                {
                    problems.Add($"{table}.{name}: model max length {maxLength?.ToString() ?? "unbounded"} > DB {col.MaxLength}");
                }

                // Writing: inserting NULL into a NOT NULL column without a default fails.
                if (!col.Nullable && property.IsNullable && !col.HasDefault && !col.IsIdentity && !property.IsKey())
                {
                    problems.Add($"{table}.{name}: DB is NOT NULL (no default) but {entity.ClrType.Name}.{property.Name} is nullable");
                }

                if (col.Type == "decimal" && property.GetPrecision() is { } p && (p != col.Precision || property.GetScale() != col.Scale))
                {
                    problems.Add($"{table}.{name}: decimal({p},{property.GetScale()}) in model vs decimal({col.Precision},{col.Scale}) in DB");
                }
            }
        }

        _output.WriteLine($"Checked {db.Model.GetEntityTypes().Count()} Identity entities / {checkedColumns} columns against LittleNestDB.");
        foreach (var p in problems)
        {
            _output.WriteLine("  PROBLEM " + p);
        }
        Assert.Empty(problems);
    }

    [Fact]
    public async Task Every_foreign_key_in_the_identity_model_exists_in_the_database()
    {
        var dbFks = new HashSet<string>();
        await using (var conn = new SqlConnection(Connection))
        {
            await conn.OpenAsync();
            await using var cmd = new SqlCommand("""
                SELECT OBJECT_NAME(fk.parent_object_id) + '.' + COL_NAME(fkc.parent_object_id, fkc.parent_column_id) + '->' + OBJECT_NAME(fk.referenced_object_id)
                FROM sys.foreign_keys fk JOIN sys.foreign_key_columns fkc ON fk.object_id = fkc.constraint_object_id
                """, conn);
            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                dbFks.Add(reader.GetString(0).ToLowerInvariant());
            }
        }

        await using var db = Identity();
        var missing = db.Model.GetEntityTypes()
            .SelectMany(e => e.GetForeignKeys())
            .Where(fk => fk.Properties.Count == 1)
            .Select(fk => $"{fk.DeclaringEntityType.GetTableName()}.{fk.Properties[0].GetColumnName()}->{fk.PrincipalEntityType.GetTableName()}")
            .Where(key => !dbFks.Contains(key.ToLowerInvariant()))
            .ToList();

        _output.WriteLine($"Database has {dbFks.Count} FK columns; Identity model FKs missing in DB: {missing.Count}");
        missing.ForEach(m => _output.WriteLine("  MISSING " + m));
        Assert.Empty(missing);
    }

    /// <summary>
    /// Reads every row of every table through Identity's model. Catches enum strings written by Commerce that
    /// Identity cannot parse, unexpected NULLs and type mismatches with real data (run after the e2e suite).
    /// </summary>
    [Fact]
    public async Task Identity_can_materialize_every_row_written_by_either_service()
    {
        await using var db = Identity();
        db.ChangeTracker.QueryTrackingBehavior = QueryTrackingBehavior.NoTracking;
        var setMethod = typeof(DbContext).GetMethods().Single(m => m.Name == nameof(DbContext.Set) && m.GetParameters().Length == 0);
        var total = 0;
        foreach (var entity in db.Model.GetEntityTypes().OrderBy(e => e.GetTableName()))
        {
            var query = (IQueryable)setMethod.MakeGenericMethod(entity.ClrType).Invoke(db, null)!;
            var count = 0;
            foreach (var _ in (IEnumerable)query)
            {
                count++;
            }
            total += count;
            _output.WriteLine($"  {entity.GetTableName(),-32} {count,5} row(s) read");
        }
        _output.WriteLine($"Materialized {total} row(s) through the Identity model without errors.");
    }
}
