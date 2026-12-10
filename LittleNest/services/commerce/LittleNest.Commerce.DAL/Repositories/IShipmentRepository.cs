
using LittleNest.Commerce.DAL.Entities;

namespace LittleNest.Commerce.DAL.Repositories
{
    public interface IShipmentRepository
    {
        Task<Shipment?> GetByIdAsync(int shipmentId);

        Task<List<Shipment>> GetBySellerOrderIdAsync(int sellerOrderId);

        Task<bool> UpdateStatusAsync(
            int shipmentId,
            string shippingStatus);
    }
}
