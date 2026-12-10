using System.Text.Json;
using LittleNest.Shared.Configuration;
using LittleNest.Shared.Hosting;
using LittleNest.Shared.ServiceClients;

namespace LittleNest.Identity.Web.Integration;

/// <summary>The only place where Identity talks to the Commerce service.</summary>
public interface ICommerceClient
{
    /// <summary>GET /api/v1/products/{id} on Commerce. 404 → IsNotFound.</summary>
    Task<ServiceResponse<CommerceProductSummary>> GetProductAsync(int productId, CancellationToken ct);

    /// <summary>POST /internal/v1/cart/items on Commerce, on behalf of the current user (their JWT is forwarded).</summary>
    Task<ServiceResponse<JsonElement>> AddToCartAsync(int productId, int quantity, CancellationToken ct);
}

/// <summary>The subset of Commerce's ProductResponse that Identity relies on.</summary>
public sealed record CommerceProductSummary(int ProductId, string ProductName, decimal Price, int StockQuantity, bool IsActive)
{
    public bool IsAvailable => IsActive && StockQuantity > 0;
}

public sealed class CommerceClient : ServiceClientBase, ICommerceClient
{
    public CommerceClient(HttpClient http, LittleNestSettings settings, IHttpContextAccessor accessor, ILogger<CommerceClient> logger)
        : base(http, settings.ClientOptions("commerce", settings.CommerceBaseUrl), accessor, logger)
    {
    }

    public Task<ServiceResponse<CommerceProductSummary>> GetProductAsync(int productId, CancellationToken ct) =>
        GetAsync<CommerceProductSummary>($"api/v1/products/{productId}", forwardUserToken: false, ct);

    public Task<ServiceResponse<JsonElement>> AddToCartAsync(int productId, int quantity, CancellationToken ct) =>
        PostAsync<JsonElement>("internal/v1/cart/items", new { productId, quantity }, forwardUserToken: true, ct);
}
