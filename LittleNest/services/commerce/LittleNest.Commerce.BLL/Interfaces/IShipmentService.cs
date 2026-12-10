
using LittleNest.Commerce.BLL.DTOs;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface IShipmentService
    {
        Task<ShipmentDto?> GetShipmentByIdAsync(int shipmentId);

        Task<List<ShipmentDto>> GetShipmentsBySellerOrderIdAsync(
            int sellerOrderId);

        Task<bool> UpdateShipmentStatusAsync(
            int shipmentId,
            string shippingStatus);
    }
}
