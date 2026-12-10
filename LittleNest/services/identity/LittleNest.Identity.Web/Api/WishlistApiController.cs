using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.Web.Integration;
using Microsoft.AspNetCore.Mvc;

namespace LittleNest.Identity.Web.Api;

/// <summary>
/// The signed-in user's wishlist. Product availability is confirmed with the Commerce service (owner of the
/// catalog) before an item is added, and "move to cart" adds the item to the Commerce cart on the user's behalf.
/// </summary>
[Route("api/v1/wishlist")]
public sealed class WishlistApiController : IdentityApiControllerBase
{
    private readonly IWishlistService _wishlist;
    private readonly ICommerceClient _commerce;
    private readonly ILogger<WishlistApiController> _logger;

    public WishlistApiController(IWishlistService wishlist, ICommerceClient commerce, ILogger<WishlistApiController> logger)
    {
        _wishlist = wishlist;
        _commerce = commerce;
        _logger = logger;
    }

    [HttpGet]
    public async Task<ActionResult<WishlistResponse>> Get(CancellationToken ct)
    {
        var result = await _wishlist.GetAsync(CurrentUserId, ct);
        return result.Succeeded ? Ok(WishlistResponse.From(result.Data!)) : Failure(result);
    }

    /// <summary>
    /// Adds a product (idempotent). 201 with the wishlist / 400 not available / 404 unknown product /
    /// 503-504 if Commerce cannot be reached.
    /// </summary>
    [HttpPost("items")]
    public async Task<ActionResult<WishlistResponse>> Add(WishlistAddRequest request, CancellationToken ct)
    {
        var product = await _commerce.GetProductAsync(request.ProductId, ct);
        if (product.IsNotFound)
        {
            return NotFoundProblem("Product not found.");
        }

        if (!product.IsSuccess || product.Value == null)
        {
            return BadRequestProblem(product.Detail ?? "The product could not be verified.");
        }

        if (!product.Value.IsAvailable)
        {
            return BadRequestProblem("This product is not available.");
        }

        var result = await _wishlist.AddItemAsync(CurrentUserId, request.ProductId, ct);
        if (!result.Succeeded)
        {
            return Failure(result);
        }

        var wishlist = await _wishlist.GetAsync(CurrentUserId, ct);
        return CreatedAtAction(nameof(Get), null, WishlistResponse.From(wishlist.Data!));
    }

    /// <summary>204 / 404 when the product is not in the wishlist.</summary>
    [HttpDelete("items/{productId:int}")]
    public async Task<IActionResult> Remove(int productId, CancellationToken ct)
    {
        var result = await _wishlist.RemoveItemAsync(CurrentUserId, productId, ct);
        return result.Succeeded ? NoContent() : Failure(result);
    }

    /// <summary>
    /// Adds the item to the user's Commerce cart (forwarding the user's JWT) and removes it from the wishlist.
    /// Returns the updated cart from Commerce. 200 / 400 (stock) / 404 / 503-504.
    /// </summary>
    [HttpPost("items/{productId:int}/move-to-cart")]
    public async Task<IActionResult> MoveToCart(int productId, [FromBody] MoveToCartRequest? request, CancellationToken ct)
    {
        var current = await _wishlist.GetAsync(CurrentUserId, ct);
        if (!current.Succeeded)
        {
            return Failure(current);
        }

        if (current.Data!.Items.All(i => i.ProductID != productId))
        {
            return NotFoundProblem("That product is not in your wishlist.");
        }

        var cart = await _commerce.AddToCartAsync(productId, request?.Quantity ?? 1, ct);
        if (!cart.IsSuccess)
        {
            return (int)cart.StatusCode switch
            {
                404 => NotFoundProblem(cart.Detail ?? "Product not found."),
                401 or 403 => ForbiddenProblem("The cart service did not accept this request."),
                _ => BadRequestProblem(cart.Detail ?? "The product could not be added to the cart.")
            };
        }

        var removed = await _wishlist.RemoveItemAsync(CurrentUserId, productId, ct);
        if (!removed.Succeeded)
        {
            _logger.LogWarning("Product {ProductId} was added to the cart but could not be removed from the wishlist: {Error}", productId, removed.Error);
        }

        return Ok(cart.Value);
    }
}
