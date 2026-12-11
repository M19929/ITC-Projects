using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.BLL.Interfaces;
using LittleNest.Commerce.DAL.Repositories;
using LittleNest.Commerce.Web.Integration;
using LittleNest.Shared.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Commerce.Web.Api;

/// <summary>The approved seller's own catalog and incoming orders.</summary>
[Route("api/v1/seller")]
[Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
public sealed class SellerWorkspaceApiController : CommerceApiControllerBase
{
    private readonly IProductService _products;
    private readonly IOrderService _orders;
    private readonly SellerAccessResolver _sellerAccess;
    private readonly ImageUrlBuilder _urls;

    public SellerWorkspaceApiController(IProductService products, IOrderService orders, SellerAccessResolver sellerAccess, ImageUrlBuilder urls)
    {
        _products = products;
        _orders = orders;
        _sellerAccess = sellerAccess;
        _urls = urls;
    }

    /// <summary>All products of the seller (including inactive). Admins may pass ?sellerId=.</summary>
    [HttpGet("products")]
    public async Task<ActionResult<IReadOnlyList<ProductResponse>>> Products([FromQuery] int? sellerId, CancellationToken ct)
    {
        var (id, denied) = await ResolveSellerAsync(sellerId, ct);
        if (denied != null)
        {
            return denied;
        }

        return Ok((await _products.GetAllProductsAsync())
            .Where(p => p.SellerId == id)
            .OrderBy(p => p.ProductName)
            .Select(p => ProductResponse.From(p, _urls))
            .ToList());
    }

    /// <summary>Seller orders (one per checkout that contained this seller's products), newest first.</summary>
    [HttpGet("orders")]
    public async Task<ActionResult<IReadOnlyList<SellerOrderSummaryResponse>>> Orders([FromQuery] int? sellerId, CancellationToken ct)
    {
        var (id, denied) = await ResolveSellerAsync(sellerId, ct);
        if (denied != null)
        {
            return denied;
        }

        return Ok((await _orders.GetSellerOrdersAsync(id!.Value)).Select(o => SellerOrderSummaryResponse.From(o, _urls)).ToList());
    }

    private async Task<(int? SellerId, ObjectResult? Denied)> ResolveSellerAsync(int? requested, CancellationToken ct)
    {
        var access = await _sellerAccess.ResolveAsync(User, ct);
        if (!access.Allowed)
        {
            return (null, ForbiddenProblem(access.DenialReason!));
        }

        if (access.IsAdmin)
        {
            return requested is > 0 ? (requested, null) : (null, FieldProblem("sellerId", "Admins must pass ?sellerId=."));
        }

        return (access.SellerId, null);
    }
}

/// <summary>Stock management: sellers see/modify their own products, admins everything.</summary>
[Route("api/v1/inventory")]
[Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
public sealed class InventoryApiController : CommerceApiControllerBase
{
    private readonly IInventoryService _inventory;
    private readonly IProductService _products;
    private readonly SellerAccessResolver _sellerAccess;

    public InventoryApiController(IInventoryService inventory, IProductService products, SellerAccessResolver sellerAccess)
    {
        _inventory = inventory;
        _products = products;
        _sellerAccess = sellerAccess;
    }

    /// <summary>?lowStockOnly=true&amp;threshold=5 (default threshold 5).</summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<InventoryResponse>>> List([FromQuery] bool lowStockOnly = false, [FromQuery] int threshold = 5, CancellationToken ct = default)
    {
        if (threshold is < 0 or > 100_000)
        {
            return FieldProblem(nameof(threshold), "threshold must be between 0 and 100000.");
        }

        var access = await _sellerAccess.ResolveAsync(User, ct);
        if (!access.Allowed)
        {
            return ForbiddenProblem(access.DenialReason!);
        }

        var items = lowStockOnly ? await _inventory.GetLowStockProductsAsync(threshold) : await _inventory.GetAllProductsStockAsync();
        return Ok(items.Where(i => access.CanManage(i.SellerId)).Select(i => InventoryResponse.From(i, threshold)).ToList());
    }

    [HttpPut("{productId:int}")]
    public async Task<ActionResult<InventoryResponse>> SetStock(int productId, StockSetRequest request, CancellationToken ct)
    {
        var denied = await CheckAsync(productId, ct);
        if (denied != null)
        {
            return denied;
        }

        await _inventory.UpdateStockQuantityAsync(new UpdateStockDto { ProductId = productId, StockQuantity = request.StockQuantity });
        return Ok(await LoadAsync(productId));
    }

    /// <summary>Relative change (e.g. +10 restock, -2 damaged). 400 if stock would go below 0.</summary>
    [HttpPost("{productId:int}/adjust")]
    public async Task<ActionResult<InventoryResponse>> Adjust(int productId, StockAdjustRequest request, CancellationToken ct)
    {
        var denied = await CheckAsync(productId, ct);
        if (denied != null)
        {
            return denied;
        }

        if (!await _inventory.AdjustStockQuantityAsync(productId, request.QuantityChange))
        {
            return FieldProblem(nameof(request.QuantityChange), "Stock cannot go below 0.");
        }

        return Ok(await LoadAsync(productId));
    }

    private async Task<ObjectResult?> CheckAsync(int productId, CancellationToken ct)
    {
        var product = await _products.GetProductByIdAsync(productId);
        if (product == null)
        {
            return NotFoundProblem("Product not found.");
        }

        var access = await _sellerAccess.ResolveAsync(User, ct);
        if (!access.Allowed)
        {
            return ForbiddenProblem(access.DenialReason!);
        }

        return access.CanManage(product.SellerId) ? null : ForbiddenProblem("You can only manage stock of your own products.");
    }

    private async Task<InventoryResponse> LoadAsync(int productId) =>
        InventoryResponse.From((await _inventory.GetAllProductsStockAsync()).First(i => i.ProductId == productId), 5);
}

/// <summary>Shipment tracking updates by the seller that owns the seller order (or an admin).</summary>
[Route("api/v1")]
[Authorize(Roles = Roles.SellerOrAdmin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
public sealed class ShipmentsApiController : CommerceApiControllerBase
{
    private readonly IShipmentService _shipments;
    private readonly IOrderService _orders;
    private readonly SellerAccessResolver _sellerAccess;

    public ShipmentsApiController(IShipmentService shipments, IOrderService orders, SellerAccessResolver sellerAccess)
    {
        _shipments = shipments;
        _orders = orders;
        _sellerAccess = sellerAccess;
    }

    [HttpGet("seller-orders/{sellerOrderId:int}/shipments")]
    public async Task<ActionResult<IReadOnlyList<ShipmentResponse>>> List(int sellerOrderId, CancellationToken ct)
    {
        var denied = await CheckAsync(sellerOrderId, ct);
        if (denied != null)
        {
            return denied;
        }

        return Ok((await _shipments.GetShipmentsBySellerOrderIdAsync(sellerOrderId)).Select(ShipmentResponse.From).ToList());
    }

    /// <summary>
    /// shippingStatus: Pending | Shipped | InTransit | Delivered | Cancelled. Also recalculates the seller order
    /// and overall order status. Cancelling a pending shipment returns its items to stock.
    /// 200 / 400 / 403 / 404 / 409 (transition not allowed).
    /// </summary>
    [HttpPatch("shipments/{shipmentId:int}/status")]
    public async Task<ActionResult<ShipmentResponse>> UpdateStatus(int shipmentId, ShipmentStatusRequest request, CancellationToken ct)
    {
        var shipment = await _shipments.GetShipmentByIdAsync(shipmentId);
        if (shipment == null)
        {
            return NotFoundProblem("Shipment not found.");
        }

        var denied = await CheckAsync(shipment.SellerOrderId, ct);
        if (denied != null)
        {
            return denied;
        }

        switch (await _shipments.ChangeShipmentStatusAsync(shipmentId, request.ShippingStatus))
        {
            case StatusUpdateOutcome.InvalidStatus:
                return FieldProblem(nameof(request.ShippingStatus), "shippingStatus must be one of: Pending, Shipped, InTransit, Delivered, Cancelled.");
            case StatusUpdateOutcome.NotFound:
                return NotFoundProblem("Shipment not found.");
            case StatusUpdateOutcome.NotAllowed:
                return ConflictProblem("A shipment can only move forward (Pending → Shipped → InTransit → Delivered) and can only be cancelled while it is still Pending.");
        }

        return Ok(ShipmentResponse.From((await _shipments.GetShipmentByIdAsync(shipmentId))!));
    }

    private async Task<ObjectResult?> CheckAsync(int sellerOrderId, CancellationToken ct)
    {
        var sellerId = await _orders.GetSellerIdForSellerOrderAsync(sellerOrderId);
        if (sellerId == null)
        {
            return NotFoundProblem("Seller order not found.");
        }

        var access = await _sellerAccess.ResolveAsync(User, ct);
        if (!access.Allowed)
        {
            return ForbiddenProblem(access.DenialReason!);
        }

        return access.CanManage(sellerId.Value) ? null : ForbiddenProblem("This seller order belongs to another store.");
    }
}

/// <summary>Payments: the order owner can read; only admins change status.</summary>
[Route("api/v1/payments")]
public sealed class PaymentsApiController : CommerceApiControllerBase
{
    private readonly IPaymentService _payments;
    private readonly IOrderService _orders;

    public PaymentsApiController(IPaymentService payments, IOrderService orders)
    {
        _payments = payments;
        _orders = orders;
    }

    [HttpGet("{paymentId:int}")]
    public async Task<ActionResult<PaymentResponse>> Get(int paymentId)
    {
        var payment = await _payments.GetPaymentByIdAsync(paymentId);
        if (payment == null)
        {
            return NotFoundProblem("Payment not found.");
        }

        var ownerId = await _orders.GetOrderUserIdAsync(payment.OrderId);
        return ownerId == CurrentUserId || User.IsAdmin() ? Ok(PaymentResponse.From(payment)) : NotFoundProblem("Payment not found.");
    }

    /// <summary>paymentStatus: Pending | Paid | Failed | Refunded. Admin only. 200 / 400 / 403 / 404 / 409 (transition not allowed).</summary>
    [Authorize(Roles = Roles.Admin, AuthenticationSchemes = LittleNestAuth.ApiScheme)]
    [HttpPatch("{paymentId:int}/status")]
    public async Task<ActionResult<PaymentResponse>> UpdateStatus(int paymentId, PaymentStatusRequest request)
    {
        if (await _payments.GetPaymentByIdAsync(paymentId) == null)
        {
            return NotFoundProblem("Payment not found.");
        }

        switch (await _payments.ChangePaymentStatusAsync(paymentId, request.PaymentStatus, request.TransactionReference))
        {
            case StatusUpdateOutcome.InvalidStatus:
                return FieldProblem(nameof(request.PaymentStatus), "paymentStatus must be one of: Pending, Paid, Failed, Refunded.");
            case StatusUpdateOutcome.NotFound:
                return NotFoundProblem("Payment not found.");
            case StatusUpdateOutcome.NotAllowed:
                return ConflictProblem("That payment change is not allowed: Pending → Paid | Failed, Failed → Pending | Paid, Paid → Refunded. Refunded is final.");
        }

        return Ok(PaymentResponse.From((await _payments.GetPaymentByIdAsync(paymentId))!));
    }
}

/// <summary>Service-to-service endpoints used by Identity (X-Internal-Api-Key + forwarded user JWT).</summary>
[Route("internal/v1")]
[InternalApi]
public sealed class InternalCommerceApiController : CommerceApiControllerBase
{
    private readonly CartOperations _operations;
    private readonly ICartService _cart;
    private readonly ImageUrlBuilder _urls;

    public InternalCommerceApiController(CartOperations operations, ICartService cart, ImageUrlBuilder urls)
    {
        _operations = operations;
        _cart = cart;
        _urls = urls;
    }

    /// <summary>Adds to the cart of the user identified by the forwarded JWT ("move to cart" from the wishlist).</summary>
    [HttpPost("cart/items")]
    public async Task<ActionResult<CartResponse>> AddToCart(CartItemRequest request)
    {
        var (status, error) = await _operations.AddAsync(CurrentUserId, request.ProductId, request.Quantity);
        if (status == 404)
        {
            return NotFoundProblem(error!);
        }

        if (status != 0)
        {
            return BadRequestProblem(error!);
        }

        return Ok(CartResponse.From((await _cart.GetCartAsync(CurrentUserId))!, _urls));
    }
}
