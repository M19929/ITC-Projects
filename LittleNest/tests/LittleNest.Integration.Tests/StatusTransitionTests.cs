using LittleNest.Commerce.BLL.Services;
using LittleNest.Commerce.DAL.Entities;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Integration.Tests;

/// <summary>
/// Shipment and payment status changes must follow the allowed transitions instead of accepting any
/// valid status name (e.g. Delivered → Pending, or Refunded → Paid). No database needed: the fake
/// repositories apply the same "current status must be in allowedFrom" rule as the real ones.
/// </summary>
public sealed class StatusTransitionTests
{
    private sealed class FakeShipments(string current) : IShipmentRepository
    {
        public string Current { get; private set; } = current;
        public Task<Shipment?> GetByIdAsync(int shipmentId) => Task.FromResult<Shipment?>(null);
        public Task<List<Shipment>> GetBySellerOrderIdAsync(int sellerOrderId) => Task.FromResult(new List<Shipment>());

        public Task<StatusUpdateOutcome> UpdateStatusAsync(int shipmentId, string shippingStatus, IReadOnlyCollection<string> allowedFrom)
        {
            if (shipmentId != 1) return Task.FromResult(StatusUpdateOutcome.NotFound);
            if (Current != shippingStatus && !allowedFrom.Contains(Current)) return Task.FromResult(StatusUpdateOutcome.NotAllowed);
            Current = shippingStatus;
            return Task.FromResult(StatusUpdateOutcome.Updated);
        }
    }

    private sealed class FakePayments(string current) : IPaymentRepository
    {
        public string Current { get; private set; } = current;
        public Task<Payment?> GetByIdAsync(int paymentId) => Task.FromResult<Payment?>(null);
        public Task<List<Payment>> GetByOrderIdAsync(int orderId) => Task.FromResult(new List<Payment>());

        public Task<StatusUpdateOutcome> UpdateStatusAsync(int paymentId, string paymentStatus, IReadOnlyCollection<string> allowedFrom, string? transactionReference = null)
        {
            if (paymentId != 1) return Task.FromResult(StatusUpdateOutcome.NotFound);
            if (Current != paymentStatus && !allowedFrom.Contains(Current)) return Task.FromResult(StatusUpdateOutcome.NotAllowed);
            Current = paymentStatus;
            return Task.FromResult(StatusUpdateOutcome.Updated);
        }
    }

    [Theory]
    [InlineData("Pending", "Shipped", StatusUpdateOutcome.Updated)]
    [InlineData("Pending", "cancelled", StatusUpdateOutcome.Updated)]
    [InlineData("Shipped", "Delivered", StatusUpdateOutcome.Updated)]
    [InlineData("Shipped", "Shipped", StatusUpdateOutcome.Updated)]
    [InlineData("Delivered", "Pending", StatusUpdateOutcome.NotAllowed)]
    [InlineData("Delivered", "Cancelled", StatusUpdateOutcome.NotAllowed)]
    [InlineData("Shipped", "Cancelled", StatusUpdateOutcome.NotAllowed)]
    [InlineData("Cancelled", "Shipped", StatusUpdateOutcome.NotAllowed)]
    [InlineData("Pending", "Lost", StatusUpdateOutcome.InvalidStatus)]
    public async Task Shipments_only_move_along_allowed_transitions(string from, string to, StatusUpdateOutcome expected)
    {
        var repo = new FakeShipments(from);
        var outcome = await new ShipmentService(repo).ChangeShipmentStatusAsync(1, to);

        Assert.Equal(expected, outcome);
        Assert.Equal(expected == StatusUpdateOutcome.Updated ? ShipmentService.NextStatuses.Keys.First(k => k.Equals(to, StringComparison.OrdinalIgnoreCase)) : from, repo.Current);
    }

    [Theory]
    [InlineData("Pending", "Paid", StatusUpdateOutcome.Updated)]
    [InlineData("Failed", "Paid", StatusUpdateOutcome.Updated)]
    [InlineData("Paid", "Refunded", StatusUpdateOutcome.Updated)]
    [InlineData("Paid", "Pending", StatusUpdateOutcome.NotAllowed)]
    [InlineData("Paid", "Failed", StatusUpdateOutcome.NotAllowed)]
    [InlineData("Refunded", "Paid", StatusUpdateOutcome.NotAllowed)]
    [InlineData("Pending", "Refunded", StatusUpdateOutcome.NotAllowed)]
    [InlineData("Pending", "Settled", StatusUpdateOutcome.InvalidStatus)]
    public async Task Payments_only_move_along_allowed_transitions(string from, string to, StatusUpdateOutcome expected)
    {
        var repo = new FakePayments(from);
        var outcome = await new PaymentService(repo).ChangePaymentStatusAsync(1, to);

        Assert.Equal(expected, outcome);
        Assert.Equal(expected == StatusUpdateOutcome.Updated ? to : from, repo.Current);
    }

    [Fact]
    public async Task Unknown_ids_are_not_found_and_the_bool_wrappers_still_work()
    {
        Assert.Equal(StatusUpdateOutcome.NotFound, await new ShipmentService(new FakeShipments("Pending")).ChangeShipmentStatusAsync(2, "Shipped"));
        Assert.Equal(StatusUpdateOutcome.NotFound, await new PaymentService(new FakePayments("Pending")).ChangePaymentStatusAsync(0, "Paid"));
        Assert.True(await new ShipmentService(new FakeShipments("Pending")).UpdateShipmentStatusAsync(1, "Shipped"));
        Assert.False(await new PaymentService(new FakePayments("Refunded")).UpdatePaymentStatusAsync(1, "Paid"));
    }

    [Fact]
    public void Only_pending_shipments_can_be_cancelled()
    {
        Assert.Equal(["Pending"], ShipmentService.AllowedFrom("Cancelled"));
        Assert.Equal(["Paid"], PaymentService.AllowedFrom("Refunded"));
    }
}
