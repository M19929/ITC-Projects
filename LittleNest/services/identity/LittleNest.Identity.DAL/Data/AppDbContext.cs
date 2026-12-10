using LittleNest.Identity.DAL.Entities;
using Microsoft.EntityFrameworkCore;

namespace LittleNest.Identity.DAL.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<ChildProfile> ChildProfiles => Set<ChildProfile>();
    public DbSet<Seller> Sellers => Set<Seller>();
    public DbSet<Address> Addresses => Set<Address>();
    public DbSet<AgeGroup> AgeGroups => Set<AgeGroup>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<ProductImage> ProductImages => Set<ProductImage>();
    public DbSet<Material> Materials => Set<Material>();
    public DbSet<Cart> Carts => Set<Cart>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<SellerOrder> SellerOrders => Set<SellerOrder>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<Shipment> Shipments => Set<Shipment>();
    public DbSet<Wishlist> Wishlists => Set<Wishlist>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<ProductComparison> ProductComparisons => Set<ProductComparison>();
    public DbSet<AIConversation> AIConversations => Set<AIConversation>();
    public DbSet<AIMessage> AIMessages => Set<AIMessage>();
    public DbSet<Recommendation> Recommendations => Set<Recommendation>();
    public DbSet<ProductSafetyAssessment> ProductSafetyAssessments => Set<ProductSafetyAssessment>();
    public DbSet<SafetyWarning> SafetyWarnings => Set<SafetyWarning>();
    public DbSet<ProductSuitabilityAssessment> ProductSuitabilityAssessments => Set<ProductSuitabilityAssessment>();
    public DbSet<FabricAnalysis> FabricAnalyses => Set<FabricAnalysis>();
    public DbSet<ProductMaterial> ProductMaterials => Set<ProductMaterial>();
    public DbSet<ProductAgeGroup> ProductAgeGroups => Set<ProductAgeGroup>();
    public DbSet<CartItem> CartItems => Set<CartItem>();
    public DbSet<WishlistItem> WishlistItems => Set<WishlistItem>();
    public DbSet<ProductComparisonItem> ProductComparisonItems => Set<ProductComparisonItem>();
    public DbSet<RecommendationItem> RecommendationItems => Set<RecommendationItem>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}
