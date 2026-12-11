using System.Security.Claims;
using LittleNest.Identity.BLL.Common;
using LittleNest.Identity.BLL.Dtos;
using LittleNest.Identity.BLL.Services;
using LittleNest.Identity.Web.Authorization;
using LittleNest.Identity.Web.ViewModels;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using LittleNest.Shared.Auth;
using LittleNest.Shared.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace LittleNest.Identity.Web.Controllers;

public class AccountController : Controller
{
    private readonly IAuthService _authService;
    private readonly LoginThrottle _throttle;

    public AccountController(IAuthService authService, LoginThrottle throttle)
    {
        _authService = authService;
        _throttle = throttle;
    }

    [AllowAnonymous]
    [HttpGet]
    public IActionResult Register()
    {
        if (User.Identity?.IsAuthenticated == true)
        {
            return RedirectToAction("Index", "Home");
        }

        return View(new RegisterViewModel());
    }

    [AllowAnonymous]
    [EnableRateLimiting(LittleNestHosting.RegisterRateLimitPolicy)]
    [HttpPost]
    public async Task<IActionResult> Register(RegisterViewModel model, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return View(model);
        }

        var result = await _authService.RegisterAsync(new RegisterUserDto
        {
            FullName = model.FullName,
            Email = model.Email,
            Phone = model.Phone,
            Password = model.Password
        }, cancellationToken);

        if (!result.Succeeded || result.Data == null)
        {
            ModelState.AddModelError(string.Empty, result.Error ?? "Registration failed.");
            return View(model);
        }

        await SignInAsync(result.Data);
        TempData["Success"] = "Your account has been created.";
        return RedirectToAction("Index", "Home");
    }

    [AllowAnonymous]
    [HttpGet]
    public IActionResult Login(string? returnUrl = null)
    {
        if (User.Identity?.IsAuthenticated == true)
        {
            return RedirectToLocal(returnUrl);
        }

        return View(new LoginViewModel { ReturnUrl = returnUrl });
    }

    [AllowAnonymous]
    [HttpPost]
    public async Task<IActionResult> Login(LoginViewModel model, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return View(model);
        }

        var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
        // Reserve the attempt before the (slow) password check, so parallel guesses cannot pass the limit.
        if (!_throttle.TryBeginAttempt(model.Email, ip, out _))
        {
            Response.StatusCode = StatusCodes.Status429TooManyRequests;
            ModelState.AddModelError(string.Empty, "Too many failed sign-in attempts. Please wait 15 minutes and try again.");
            return View(model);
        }

        ServiceResult<AuthenticatedUserDto> result;
        try
        {
            result = await _authService.LoginAsync(new LoginDto
            {
                Email = model.Email,
                Password = model.Password
            }, cancellationToken);
        }
        catch
        {
            _throttle.Release(model.Email, ip);
            throw;
        }

        if (!result.Succeeded || result.Data == null)
        {
            _throttle.RecordFailure(model.Email, ip);
            ModelState.AddModelError(string.Empty, result.Error ?? "Invalid email or password.");
            return View(model);
        }

        _throttle.Reset(model.Email, ip);
        await SignInAsync(result.Data);
        TempData["Success"] = "You are signed in.";
        return RedirectToLocal(model.ReturnUrl);
    }

    [Authorize]
    [HttpPost]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        TempData["Success"] = "You are signed out.";
        return RedirectToAction("Index", "Home");
    }

    [AllowAnonymous]
    [HttpGet]
    public IActionResult AccessDenied()
    {
        return View();
    }

    private async Task SignInAsync(AuthenticatedUserDto user)
    {
        var principal = AuthClaims.CreatePrincipal(user);
        await HttpContext.SignInAsync(
            CookieAuthenticationDefaults.AuthenticationScheme,
            principal,
            new AuthenticationProperties
            {
                IsPersistent = true,
                AllowRefresh = true
            });
    }

    private IActionResult RedirectToLocal(string? returnUrl)
    {
        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return Redirect(returnUrl);
        }

        return RedirectToAction("Index", "Home");
    }
}
