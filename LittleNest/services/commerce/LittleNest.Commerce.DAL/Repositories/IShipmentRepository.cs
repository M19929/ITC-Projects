
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface IShipmentRepository
    {
        Task<Shipment?> GetByIdAsync(int shipmentId);

        Task<List<Shipment>> GetBySellerOrderIdAsync(int sellerOrderId);

        /// <summary>
        /// Moves the shipment to <paramref name="shippingStatus"/> if its current status is in
        /// <paramref name="allowedFrom"/> (same status = no change). Cancelling puts the items back in stock.
        /// </summary>
        Task<StatusUpdateOutcome> UpdateStatusAsync(
            int shipmentId,
            string shippingStatus,
            IReadOnlyCollection<string> allowedFrom);
    }
}
