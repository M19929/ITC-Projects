using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.BLL.Services;
using LittleNest.Commerce.DAL.Data;
using LittleNest.Commerce.DAL.Repositories;
using LittleNest.Commerce.Web.Api;
using LittleNest.Commerce.Web.Integration;
using LittleNest.Shared.Auth;
using LittleNest.Shared.Configuration;
using LittleNest.Shared.Hosting;
using Microsoft.EntityFrameworkCore;

// Fails fast with a list of every missing/invalid LITTLENEST_* variable (see .env.example).
var settings = LittleNestHosting.LoadSettingsOrExit(LittleNestService.Commerce);

var builder = WebApplication.CreateBuilder(args);
builder.AddLittleNestDefaults(settings)
    .AddDbContextCheck<LittleNestDbContext>("database", tags: new[] { LittleNestHosting.ReadyTag });

builder.Services.AddControllersWithViews();

// No EnableRetryOnFailure: repositories open explicit transactions (checkout, stock), which the
// SQL Server retrying strategy rejects. Transient failures surface as 500 problem+json instead.
builder.Services.AddDbContext<LittleNestDbContext>(options =>
    options.UseSqlServer(settings.DbConnection, sql => sql.CommandTimeout(settings.DbCommandTimeoutSeconds)));

// Repositories
builder.Services.AddScoped<IProductRepository, ProductRepository>();
builder.Services.AddScoped<ICategoryRepository, CategoryRepository>();
builder.Services.AddScoped<IProductImageRepository, ProductImageRepository>();
builder.Services.AddScoped<IProductCatalogRepository, ProductCatalogRepository>();
builder.Services.AddScoped<ICartRepository, CartRepository>();
builder.Services.AddScoped<IOrderRepository, OrderRepository>();
builder.Services.AddScoped<IAddressRepository, AddressRepository>();
builder.Services.AddScoped<IShipmentRepository, ShipmentRepository>();
builder.Services.AddScoped<IPaymentRepository, PaymentRepository>();
builder.Services.AddScoped<IInventoryRepository, InventoryRepository>();

// Business services
builder.Services.AddScoped<IProductService, ProductService>();
builder.Services.AddScoped<ICategoryService, CategoryService>();
builder.Services.AddScoped<IProductImageService, ProductImageService>();
builder.Services.AddScoped<IProductCatalogService, ProductCatalogService>();
builder.Services.AddScoped<ICartService, CartService>();
builder.Services.AddScoped<IOrderService, OrderService>();
builder.Services.AddScoped<IAddressService, AddressService>();
builder.Services.AddScoped<IShipmentService, ShipmentService>();
builder.Services.AddScoped<IPaymentService, PaymentService>();
builder.Services.AddScoped<IInventoryService, InventoryService>();

// Auth: Commerce never issues tokens; it validates the JWTs issued by Identity (same issuer/audience/secret).
builder.Services.AddAuthentication(LittleNestAuth.ApiScheme).AddLittleNestJwt(settings);
builder.Services.AddAuthorization(options => options.AddLittleNestPolicies());

// Integration layer
builder.Services.AddServiceClient<IIdentityClient, IdentityClient>();
builder.Services.AddScoped<SellerAccessResolver>();
builder.Services.AddScoped<CartOperations>();
builder.Services.AddSingleton<ProductImageStorage>();
builder.Services.AddSingleton<ImageUrlBuilder>();

var app = builder.Build();

if (settings.DbAutoMigrate)
{
    await MigrateAndSeedAsync(app);
}

app.UseLittleNestDefaults(mvcErrorPath: settings.EnableLegacyMvc ? "/Home/Error" : null);

app.UseStaticFiles();   // runtime-uploaded product images under wwwroot/images/products
app.MapStaticAssets();
app.MapControllers();   // /api/v1/* and /internal/v1/* (attribute routed)
if (settings.EnableLegacyMvc)
{
    // The original MVC screens take userId from the query string and have no authentication:
    // only for local demos, never enable in a shared environment.
    app.MapControllerRoute(
            name: "default",
            pattern: "{controller=Home}/{action=Index}/{id?}")
        .WithStaticAssets();
}

app.Run();

static async Task MigrateAndSeedAsync(WebApplication app)
{
    using var scope = app.Services.CreateScope();
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("Database");
    var db = scope.ServiceProvider.GetRequiredService<LittleNestDbContext>();
    using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(120));

    var pending = (await db.Database.GetPendingMigrationsAsync(timeout.Token)).ToList();
    logger.LogInformation("Applying {Count} pending migration(s): {Migrations}", pending.Count, pending.Count == 0 ? "none" : string.Join(", ", pending));
    await db.Database.MigrateAsync(timeout.Token);

    var (materials, ageGroups) = await ReferenceDataSeeder.SeedAsync(db, timeout.Token);
    logger.LogInformation("Reference data seeded: {Materials} material(s), {AgeGroups} age group(s) inserted", materials, ageGroups);
}

/// <summary>Exposed for WebApplicationFactory-based tests.</summary>
public partial class Program;
