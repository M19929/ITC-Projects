using LittleNest.Identity.BLL;
using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.DAL.Data;
using LittleNest.Identity.DAL.Enums;
using LittleNest.Identity.Web.Authorization;
using LittleNest.Identity.Web.Integration;
using LittleNest.Shared.Auth;
using LittleNest.Shared.Configuration;
using LittleNest.Shared.Errors;
using LittleNest.Shared.Hosting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

// Fails fast with a list of every missing/invalid LITTLENEST_* variable (see .env.example).
var settings = LittleNestHosting.LoadSettingsOrExit(LittleNestService.Identity);

var builder = WebApplication.CreateBuilder(args);
builder.AddLittleNestDefaults(settings)
    .AddDbContextCheck<AppDbContext>("database", tags: new[] { LittleNestHosting.ReadyTag });

builder.Services.AddControllersWithViews(options =>
{
    // Protects the cookie-based MVC forms. JSON API controllers opt out via ApiControllerBase ([IgnoreAntiforgeryToken]).
    options.Filters.Add(new AutoValidateAntiforgeryTokenAttribute());
});

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(settings.DbConnection, sql =>
    {
        sql.CommandTimeout(settings.DbCommandTimeoutSeconds);
        sql.EnableRetryOnFailure(maxRetryCount: 3);
    }));

// One entry scheme: JWT bearer for /api, /internal and /health; the original cookie login for MVC pages.
const string SmartScheme = "LittleNest";
builder.Services.AddAuthentication(SmartScheme)
    .AddPolicyScheme(SmartScheme, "JWT for APIs, cookie for MVC pages", options =>
    {
        options.ForwardDefaultSelector = ctx => ApiPaths.IsApi(ctx.Request.Path)
            ? LittleNestAuth.ApiScheme
            : CookieAuthenticationDefaults.AuthenticationScheme;
    })
    .AddCookie(CookieAuthenticationDefaults.AuthenticationScheme, options =>
    {
        options.LoginPath = "/Account/Login";
        options.AccessDeniedPath = "/Account/AccessDenied";
        options.Cookie.Name = ".LittleNest.Auth";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.Cookie.SecurePolicy = settings.EnforceHttps ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
        options.SlidingExpiration = true;
        options.ExpireTimeSpan = TimeSpan.FromHours(8);
    })
    .AddLittleNestJwt(settings);

builder.Services.AddAuthorization(options =>
{
    // Used by both MVC and API: role + approval are re-read from the database on every request
    // by DbRoleClaimsTransformation, so approvals/rejections take effect immediately.
    options.AddPolicy("ApprovedSeller", policy =>
    {
        policy.RequireAuthenticatedUser();
        policy.RequireRole(UserRole.Seller.ToString());
        policy.RequireClaim(AppClaimTypes.SellerApproved, "true");
    });
    options.AddLittleNestPolicies();
});

builder.Services.AddScoped<IClaimsTransformation, DbRoleClaimsTransformation>();
builder.Services.AddLittleNestBusiness();
builder.Services.AddSingleton<JwtTokenIssuer>();
builder.Services.AddServiceClient<ICommerceClient, CommerceClient>();
builder.Services.Configure<AdminSeedOptions>(options =>
{
    options.Email = Environment.GetEnvironmentVariable("LITTLENEST_ADMIN_EMAIL")?.Trim();
    options.Password = Environment.GetEnvironmentVariable("LITTLENEST_ADMIN_PASSWORD");
    options.FullName = Environment.GetEnvironmentVariable("LITTLENEST_ADMIN_FULLNAME")?.Trim();
});

var app = builder.Build();

app.UseLittleNestDefaults(mvcErrorPath: "/Home/Error");

app.MapStaticAssets();
app.MapControllers(); // /api/v1/* and /internal/v1/* (attribute routed)
if (settings.EnableLegacyMvc)
{
    app.MapControllerRoute(
            name: "default",
            pattern: "{controller=Home}/{action=Index}/{id?}")
        .WithStaticAssets();
}

await SeedAdminAsync(app);

app.Run();

static async Task SeedAdminAsync(WebApplication app)
{
    using var scope = app.Services.CreateScope();
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("AdminSeed");
    try
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        await scope.ServiceProvider.GetRequiredService<IAdminSeedService>().SeedAsync(timeout.Token);
    }
    catch (Exception ex)
    {
        logger.LogWarning(ex, "Admin seed did not run. Apply migrations (Commerce service owns them) and confirm SQL Server is reachable.");
    }
}

/// <summary>Exposed for WebApplicationFactory-based tests.</summary>
public partial class Program;
