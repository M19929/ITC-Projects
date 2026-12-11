using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using System.Text.Json;
using LittleNest.Shared.Configuration;
using LittleNest.Shared.Errors;
using LittleNest.Shared.Http;
using LittleNest.Shared.Json;
using LittleNest.Shared.ServiceClients;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace LittleNest.Shared.Hosting;

public static class LittleNestHosting
{
    public const string CorsPolicy = "LittleNestFrontend";
    public const string RegisterRateLimitPolicy = "register";
    public const string ReadyTag = "ready";

    /// <summary>
    /// Loads .env, validates every required variable and exits with a clear list of problems if any are missing.
    /// </summary>
    public static LittleNestSettings LoadSettingsOrExit(LittleNestService service)
    {
        var envFile = DotEnv.Load();
        try
        {
            var settings = LittleNestSettings.Load(service);
            Console.WriteLine($"[{settings.ServiceName}] configuration loaded from {(envFile ?? "process environment only")}");
            return settings;
        }
        catch (ConfigurationValidationException ex)
        {
            Console.Error.WriteLine(ex.Message);
            Environment.Exit(78); // EX_CONFIG
            throw; // unreachable
        }
    }

    /// <summary>Registers logging, settings, problem details, exception handling, CORS, JSON, health checks and limits.</summary>
    public static IHealthChecksBuilder AddLittleNestDefaults(this WebApplicationBuilder builder, LittleNestSettings settings)
    {
        builder.WebHost.UseUrls(settings.ListenUrl);

        // MapStaticAssets otherwise registers a GET/HEAD "{**path:file}" runtime fallback endpoint that matches every
        // path, so a GET on a POST-only API route became 404 instead of 405. Files are still served from the build
        // manifest, and runtime uploads by UseStaticFiles.
        builder.Configuration["DisableStaticAssetNotFoundRuntimeFallback"] = "true";
        builder.WebHost.ConfigureKestrel(k =>
        {
            k.AddServerHeader = false;
            k.Limits.MaxRequestBodySize = Math.Max(settings.UploadMaxBytes + 64 * 1024, 1024 * 1024);
        });

        builder.Logging.ClearProviders();
        if (settings.LogFormat == "json")
        {
            builder.Logging.AddJsonConsole(o =>
            {
                o.IncludeScopes = true;
                o.UseUtcTimestamp = true;
                o.TimestampFormat = "yyyy-MM-dd'T'HH:mm:ss.fff'Z'";
                o.JsonWriterOptions = new JsonWriterOptions { Indented = false };
            });
        }
        else
        {
            builder.Logging.AddSimpleConsole(o =>
            {
                o.IncludeScopes = true;
                o.SingleLine = true;
                o.UseUtcTimestamp = true;
                o.TimestampFormat = "HH:mm:ss.fff ";
            });
        }

        builder.Logging.AddFilter("Microsoft.EntityFrameworkCore.Database.Command", LogLevel.Warning);
        builder.Logging.AddFilter("System.Net.Http.HttpClient", LogLevel.Warning);

        var services = builder.Services;
        services.AddSingleton(settings);
        services.AddHttpContextAccessor();
        services.AddTransient<CorrelationIdPropagationHandler>();

        services.AddProblemDetails(o => o.CustomizeProblemDetails = ProblemDetailsSetup.Customize);
        services.AddExceptionHandler<GlobalExceptionHandler>();

        services.Configure<Microsoft.AspNetCore.Http.Json.JsonOptions>(o => LittleNestJson.Configure(o.SerializerOptions));
        services.Configure<Microsoft.AspNetCore.Mvc.JsonOptions>(o => LittleNestJson.Configure(o.JsonSerializerOptions));

        // PostConfigure: MVC's own ApiBehaviorOptionsSetup (registered later by AddControllers) would overwrite a Configure.
        services.PostConfigure<Microsoft.AspNetCore.Mvc.ApiBehaviorOptions>(o => o.InvalidModelStateResponseFactory = InvalidModelStateResponses.Create);
        services.Configure<FormOptions>(o => o.MultipartBodyLengthLimit = settings.UploadMaxBytes + 64 * 1024);
        services.Configure<HostOptions>(o => o.ShutdownTimeout = TimeSpan.FromSeconds(20));

        services.AddCors(options => options.AddPolicy(CorsPolicy, policy =>
        {
            if (settings.CorsAllowedOrigins.Count == 0)
            {
                return; // same-origin only
            }

            policy.WithOrigins(settings.CorsAllowedOrigins.ToArray())
                .WithMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .WithHeaders("Authorization", "Content-Type", "Accept", CorrelationId.HeaderName)
                .WithExposedHeaders(CorrelationId.HeaderName, "Location", "WWW-Authenticate")
                .AllowCredentials()
                .SetPreflightMaxAge(TimeSpan.FromMinutes(10));
        }));

        // Abuse protection: per-IP limit on account creation, per-account+IP lockout on failed logins.
        services.AddMemoryCache();
        services.AddSingleton<LittleNest.Shared.Auth.LoginThrottle>();
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy(RegisterRateLimitPolicy, ctx => RateLimitPartition.GetFixedWindowLimiter(
                ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = settings.RegisterPerMinutePerIp, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
            options.OnRejected = async (ctx, ct) =>
            {
                ctx.HttpContext.Response.Headers.RetryAfter = "60";
                await LittleNest.Shared.Auth.LittleNestAuth.WriteProblemAsync(ctx.HttpContext, 429, "Too many requests",
                    "Too many attempts. Please wait a minute and try again.", ApiErrorCodes.TooManyRequests);
            };
        });

        return services.AddHealthChecks()
            .AddCheck("self", () => HealthCheckResult.Healthy("process is running"));
    }

    public static IHttpClientBuilder AddServiceClient<TClient, TImplementation>(this IServiceCollection services)
        where TClient : class
        where TImplementation : class, TClient
    {
        return services.AddHttpClient<TClient, TImplementation>()
            .AddHttpMessageHandler<CorrelationIdPropagationHandler>();
    }

    public static ServiceClientOptions ClientOptions(this LittleNestSettings settings, string serviceName, Uri baseUrl) => new()
    {
        ServiceName = serviceName,
        BaseUrl = baseUrl,
        Timeout = TimeSpan.FromSeconds(settings.HttpTimeoutSeconds),
        RetryCount = settings.HttpRetryCount,
        InternalApiKey = settings.InternalApiKey
    };

    /// <summary>
    /// Middleware order: forwarded headers (only with LITTLENEST_TRUSTED_PROXIES) → correlation id (outermost, so the request log sees the final status) → exception handler →
    /// problem bodies for empty API error responses → HTTPS (optional) → routing → CORS → authentication → authorization.
    /// </summary>
    public static void UseLittleNestDefaults(this WebApplication app, string? mvcErrorPath = null)
    {
        var settings = app.Services.GetRequiredService<LittleNestSettings>();
        var logger = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("LittleNest.Host");

        // Behind a reverse proxy every request comes from the proxy's address, so rate limits and login lockouts
        // would be shared by all users. Take the client IP from X-Forwarded-For, but only when the TCP peer is one
        // of the configured proxies (never from arbitrary clients, which could pick any IP they like).
        if (settings.TrustedProxies.Count > 0)
        {
            var forwarded = new ForwardedHeadersOptions
            {
                ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto,
                ForwardLimit = settings.TrustedProxies.Count
            };
            forwarded.KnownIPNetworks.Clear();
            forwarded.KnownProxies.Clear();
            foreach (var proxy in settings.TrustedProxies)
            {
                forwarded.KnownProxies.Add(proxy);
            }

            app.UseForwardedHeaders(forwarded);
        }

        app.UseMiddleware<CorrelationIdMiddleware>();
        if (mvcErrorPath != null && !app.Environment.IsDevelopment())
        {
            app.UseExceptionHandler(mvcErrorPath);
        }
        else
        {
            app.UseExceptionHandler();
        }

        app.UseWhen(ctx => ApiPaths.IsApi(ctx.Request.Path), branch => branch.UseStatusCodePages());

        if (settings.EnforceHttps)
        {
            app.UseHsts();
            app.UseHttpsRedirection();
        }

        app.UseMiddleware<SecurityHeadersMiddleware>();
        app.UseRouting();
        app.UseCors(CorsPolicy);
        app.UseRateLimiter();
        app.UseAuthentication();
        app.UseAuthorization();

        app.MapHealthChecks("/health/live", new HealthCheckOptions
        {
            Predicate = check => check.Name == "self",
            ResponseWriter = WriteHealthAsync
        }).AllowAnonymous();
        app.MapHealthChecks("/health/ready", new HealthCheckOptions
        {
            Predicate = check => check.Name == "self" || check.Tags.Contains(ReadyTag),
            ResponseWriter = WriteHealthAsync
        }).AllowAnonymous();

        var lifetime = app.Services.GetRequiredService<IHostApplicationLifetime>();
        lifetime.ApplicationStarted.Register(() => logger.LogInformation(
            "{Service} started on {Url} (environment {Environment}, CORS origins: {Origins})",
            settings.ServiceName, settings.ListenUrl, app.Environment.EnvironmentName,
            settings.CorsAllowedOrigins.Count == 0 ? "none" : string.Join(", ", settings.CorsAllowedOrigins)));
        lifetime.ApplicationStopping.Register(() => logger.LogInformation(
            "{Service} is shutting down: draining in-flight requests (up to 20s).", settings.ServiceName));
        lifetime.ApplicationStopped.Register(() => logger.LogInformation("{Service} stopped cleanly.", settings.ServiceName));
    }

    private static Task WriteHealthAsync(HttpContext context, HealthReport report)
    {
        context.Response.ContentType = "application/json";
        var settings = context.RequestServices.GetRequiredService<LittleNestSettings>();
        var body = new
        {
            service = settings.ServiceName,
            status = report.Status.ToString(),
            totalDurationMs = Math.Round(report.TotalDuration.TotalMilliseconds, 1),
            checks = report.Entries.ToDictionary(
                e => e.Key,
                e => new
                {
                    status = e.Value.Status.ToString(),
                    description = e.Value.Description,
                    durationMs = Math.Round(e.Value.Duration.TotalMilliseconds, 1)
                })
        };
        return context.Response.WriteAsync(JsonSerializer.Serialize(body, LittleNestJson.Options));
    }
}
