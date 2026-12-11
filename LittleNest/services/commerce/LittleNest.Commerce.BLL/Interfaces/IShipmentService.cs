
using LittleNest.Commerce.BLL.DTOs;
using LittleNest.Commerce.DAL.Repositories;

namespace LittleNest.Commerce.BLL.Interfaces
{
    public interface IShipmentService
    {
        Task<ShipmentDto?> GetShipmentByIdAsync(int shipmentId);

        Task<List<ShipmentDto>> GetShipmentsBySellerOrderIdAsync(
            int sellerOrderId);

        /// <summary>True when the status was changed (or already had that value).</summary>
        Task<bool> UpdateShipmentStatusAsync(
            int shipmentId,
            string shippingStatus);

        /// <summary>Like <see cref="UpdateShipmentStatusAsync"/>, with the reason when it is refused.</summary>
        Task<StatusUpdateOutcome> ChangeShipmentStatusAsync(
            int shipmentId,
            string shippingStatus);
    }
}
