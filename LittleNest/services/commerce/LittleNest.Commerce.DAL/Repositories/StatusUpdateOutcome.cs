namespace LittleNest.Commerce.DAL.Repositories
{
    /// <summary>Result of a shipment or payment status change.</summary>
    public enum StatusUpdateOutcome
    {
        Updated,
        NotFound,
        /// <summary>Not one of the known status values.</summary>
        InvalidStatus,
        /// <summary>A known status that cannot follow the current one (e.g. Delivered -> Pending).</summary>
        NotAllowed
    }
}
