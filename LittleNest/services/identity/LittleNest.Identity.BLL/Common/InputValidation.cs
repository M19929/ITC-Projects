using System.ComponentModel.DataAnnotations;
using LittleNest.Identity.DAL.Enums;

namespace LittleNest.Identity.BLL.Common;

internal static class InputValidation
{
    public static string? RequiredText(string? value, string field, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return $"{field} is required.";
        }

        if (value.Trim().Length > maxLength)
        {
            return $"{field} must be at most {maxLength} characters.";
        }

        return null;
    }

    public static string? OptionalText(string? value, string field, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        if (value.Trim().Length > maxLength)
        {
            return $"{field} must be at most {maxLength} characters.";
        }

        return null;
    }

    public static string? Email(string? email)
    {
        var required = RequiredText(email, "Email", 150);
        if (required != null)
        {
            return required;
        }

        if (!new EmailAddressAttribute().IsValid(email!.Trim()))
        {
            return "Email is not valid.";
        }

        return null;
    }

    public static string? Password(string? password)
    {
        if (string.IsNullOrEmpty(password) || password.Length < 8)
        {
            return "Password must be at least 8 characters.";
        }

        if (password.Length > 128)
        {
            return "Password must be at most 128 characters.";
        }

        if (!password.Any(char.IsLetter) || !password.Any(char.IsDigit))
        {
            return "Password must include at least one letter and one digit.";
        }

        return null;
    }

    public static string? Gender(Gender gender)
    {
        return Enum.IsDefined(gender) ? null : "Gender is not valid.";
    }

    public static string? DateOfBirth(DateTime dateOfBirth)
    {
        var date = dateOfBirth.Date;
        if (date < new DateTime(1900, 1, 1))
        {
            return "Date of birth cannot be before 1900.";
        }

        if (date > DateTime.Today)
        {
            return "Date of birth cannot be in the future.";
        }

        return null;
    }

    public static string? Quantity(int quantity)
    {
        return quantity > 0 ? null : "Quantity must be at least 1.";
    }
}
