using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.DAL.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace LittleNest.Identity.BLL;

public static class DependencyInjection
{
    public static IServiceCollection AddLittleNestBusiness(this IServiceCollection services)
    {
        services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IUserProfileService, UserProfileService>();
        services.AddScoped<IChildProfileService, ChildProfileService>();
        services.AddScoped<IAddressService, AddressService>();
        services.AddScoped<ISellerService, SellerService>();
        services.AddScoped<ICartService, CartService>();
        services.AddScoped<IWishlistService, WishlistService>();
        services.AddScoped<IAdminSeedService, AdminSeedService>();
        return services;
    }
}
