using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace LittleNest.Commerce.DAL.Data;

/// <summary>
/// Used only by `dotnet ef` (migrations add / script / database update) so the tools do not need to boot the web host.
/// Reads LITTLENEST_DB_CONNECTION; creating or scripting migrations works without a reachable database.
/// </summary>
public sealed class LittleNestDbContextFactory : IDesignTimeDbContextFactory<LittleNestDbContext>
{
    public LittleNestDbContext CreateDbContext(string[] args)
    {
        var connection = Environment.GetEnvironmentVariable("LITTLENEST_DB_CONNECTION")
                         ?? "Server=localhost;Database=LittleNestDB;Integrated Security=false;TrustServerCertificate=True";
        var options = new DbContextOptionsBuilder<LittleNestDbContext>()
            .UseSqlServer(connection)
            .Options;
        return new LittleNestDbContext(options);
    }
}
