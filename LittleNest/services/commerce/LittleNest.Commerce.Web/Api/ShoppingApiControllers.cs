using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.BLL.Services;
using LittleNest.Commerce.Web.Integration;
using LittleNest.Shared.Auth;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Commerce.Web.Api;

/// <summary>Shared cart logic for the public cart API and the internal endpoint Identity uses for "move to cart".</summary>
public sealed class CartOperations
{
    private readonly ICartService _cart;
    private readonly IProductService _products;

    public CartOperations(ICartService cart, IProductService products)
    {
        _cart = cart;
        _products = products;
    }

    /// <summary>Returns (status, error) where status is 0 on success, else 400/404.</summary>
    public async Task<(int Status, string? Error)> AddAsync(int userId, int productId, int quantity)
    {
        var product = await _products.GetProductByIdAsync(productId);
        if (product == null)
        {
            return (404, "Product not found.");
        }

        if (!product.IsActive || product.StockQuantity <= 0)
        {
            return (400, "This product is not available.");
        }

        var existing = (await _cart.GetCartAsync(userId))?.Items.FirstOrDefault(i => i.ProductId == productId)?.Quantity ?? 0;
        if (existing + quantity > product.StockQuantity)
        {
            return (400, $"Only {product.StockQuantity} in stock (you already have {existing} in your cart).");
        }

        return await _cart.AddToCartAsync(new AddToCartDto { UserId = userId, ProductId = productId, Quantity = quantity })
            ? (0, null)
            : (400, "The product could not be added to the cart.");
    }
}

/// <summary>The signed-in user's shopping cart.</summary>
[Route("api/v1/cart")]
public sealed class CartApiController : CommerceApiControllerBase
{
    private readonly ICartService _cart;
    private readonly IProductService _products;
    private readonly CartOperations _operations;
    private readonly ImageUrlBuilder _urls;

    public CartApiController(ICartService cart, IProductService products, CartOperations operations, ImageUrlBuilder urls)
    {
        _cart = cart;
        _products = products;
        _operations = operations;
        _urls = urls;
    }

    [HttpGet]
    public async Task<ActionResult<CartResponse>> Get() => Ok(await LoadAsync());

    /// <summary>Adds quantity (merged with an existing line). 200 / 400 (stock) / 404.</summary>
    [HttpPost("items")]
    public async Task<ActionResult<CartResponse>> Add(CartItemRequest request)
    {
        var (status, error) = await _operations.AddAsync(CurrentUserId, request.ProductId, request.Quantity);
        return status switch
        {
            0 => Ok(await LoadAsync()),
            404 => NotFoundProblem(error!),
            _ => BadRequestProblem(error!)
        };
    }

    /// <summary>Sets the quantity of a line. 200 / 400 (stock) / 404 (not in cart).</summary>
    [HttpPut("items/{productId:int}")]
    public async Task<ActionResult<CartResponse>> SetQuantity(int productId, CartQuantityRequest request)
    {
        var cart = await _cart.GetCartAsync(CurrentUserId);
        if (cart?.Items.Any(i => i.ProductId == productId) != true)
        {
            return NotFoundProblem("That product is not in your cart.");
        }

        var product = await _products.GetProductByIdAsync(productId);
        if (product == null || !product.IsActive)
        {
            return BadRequestProblem("This product is no longer available.");
        }

        if (request.Quantity > product.StockQuantity)
        {
            return BadRequestProblem($"Only {product.StockQuantity} in stock.");
        }

        return await _cart.UpdateQuantityAsync(CurrentUserId, productId, request.Quantity)
            ? Ok(await LoadAsync())
            : BadRequestProblem("The quantity could not be updated.");
    }

    [HttpDelete("items/{productId:int}")]
    public async Task<ActionResult<CartResponse>> Remove(int productId) =>
        await _cart.RemoveItemAsync(CurrentUserId, productId)
            ? Ok(await LoadAsync())
            : NotFoundProblem("That product is not in your cart.");

    [HttpDelete]
    public async Task<IActionResult> Clear()
    {
        await _cart.ClearCartAsync(CurrentUserId);
        return NoContent();
    }

    private async Task<CartResponse> LoadAsync() =>
        CartResponse.From(await _cart.GetCartAsync(CurrentUserId) ?? new CartDto { UserId = CurrentUserId }, _urls);
}

/// <summary>Checkout and order history of the signed-in user.</summary>
[Route("api/v1/orders")]
public sealed class OrdersApiController : CommerceApiControllerBase
{
    private readonly IOrderService _orders;
    private readonly ICartService _cart;
    private readonly IPaymentService _payments;
    private readonly IIdentityClient _identity;
    private readonly ImageUrlBuilder _urls;
    private readonly ILogger<OrdersApiController> _logger;

    public OrdersApiController(IOrderService orders, ICartService cart, IPaymentService payments, IIdentityClient identity, ImageUrlBuilder urls, ILogger<OrdersApiController> logger)
    {
        _orders = orders;
        _cart = cart;
        _payments = payments;
        _identity = identity;
        _urls = urls;
        _logger = logger;
    }

    /// <summary>
    /// Places an order from the cart. The address is verified with Identity (owner check with the forwarded JWT).
    /// 201 / 400 (empty cart, stock, payment method, address) / 503-504 if Identity is unreachable.
    /// </summary>
    [HttpPost]
    public async Task<ActionResult<OrderDetailsResponse>> Checkout(CheckoutRequest request, CancellationToken ct)
    {
        var userId = CurrentUserId;
        var paymentMethod = OrderService.NormalizePaymentMethod(request.PaymentMethod);
        if (paymentMethod == null)
        {
            return FieldProblem(nameof(request.PaymentMethod),
                $"paymentMethod must be one of: {string.Join(", ", OrderService.PaymentMethods)}.");
        }

        var address = await _identity.GetUserAddressAsync(userId, request.AddressId, ct);
        if (!address.IsSuccess)
        {
            return (int)address.StatusCode == 404
                ? FieldProblem(nameof(request.AddressId), "Address not found. Add it in your account first.")
                : ForbiddenProblem(address.Detail ?? "The address could not be verified.");
        }

        var cart = await _cart.GetCartAsync(userId);
        if (cart == null || cart.Items.Count == 0)
        {
            return BadRequestProblem("Your cart is empty.");
        }

        var shortages = cart.Items.Where(i => i.Quantity > i.StockQuantity).Select(i => $"{i.ProductName} (only {i.StockQuantity} left)").ToList();
        if (shortages.Count > 0)
        {
            return BadRequestProblem("Not enough stock for: " + string.Join(", ", shortages) + ".");
        }

        if (cart.TotalAmount > OrderService.MaxOrderTotal)
        {
            return BadRequestProblem("The order total is above the maximum of EGP 99,999,999.99 per order. Split it into smaller orders.");
        }

        var orderId = await _orders.CheckoutAsync(new CheckoutDto { UserId = userId, AddressId = request.AddressId, PaymentMethod = paymentMethod });
        if (orderId == null)
        {
            return BadRequestProblem("The order could not be placed: your cart changed or a product is no longer available. Review your cart and try again.");
        }

        _logger.LogInformation("Order {OrderId} placed by user {UserId} ({ItemCount} items, address {AddressId})", orderId, userId, cart.TotalItems, request.AddressId);
        var details = await LoadDetailsAsync(orderId.Value, userId);
        return CreatedAtAction(nameof(Get), new { orderId }, details);
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<OrderSummaryResponse>>> List() =>
        Ok((await _orders.GetOrdersForUserAsync(CurrentUserId)).Select(OrderSummaryResponse.From).ToList());

    /// <summary>Owner or admin. 200 / 404.</summary>
    [HttpGet("{orderId:int}")]
    public async Task<ActionResult<OrderDetailsResponse>> Get(int orderId)
    {
        var ownerId = await _orders.GetOrderUserIdAsync(orderId);
        if (ownerId == null || (ownerId != CurrentUserId && !User.IsAdmin()))
        {
            return NotFoundProblem("Order not found.");
        }

        return Ok(await LoadDetailsAsync(orderId, ownerId.Value));
    }

    [HttpGet("{orderId:int}/payments")]
    public async Task<ActionResult<IReadOnlyList<PaymentResponse>>> Payments(int orderId)
    {
        var ownerId = await _orders.GetOrderUserIdAsync(orderId);
        if (ownerId == null || (ownerId != CurrentUserId && !User.IsAdmin()))
        {
            return NotFoundProblem("Order not found.");
        }

        return Ok((await _payments.GetPaymentsByOrderIdAsync(orderId)).Select(PaymentResponse.From).ToList());
    }

    private async Task<OrderDetailsResponse> LoadDetailsAsync(int orderId, int ownerId)
    {
        var details = await _orders.GetOrderDetailsAsync(orderId, ownerId)
                      ?? throw new InvalidOperationException($"Order {orderId} could not be loaded.");
        return OrderDetailsResponse.From(details, await _payments.GetPaymentsByOrderIdAsync(orderId), _urls);
    }
}
