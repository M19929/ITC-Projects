using LittleNest.Shared.Configuration;

namespace LittleNest.Commerce.Web.Integration;

/// <summary>
/// Stores product images under wwwroot/images/products with server-generated names.
/// Validates extension, declared content type, size and the file's magic bytes (a renamed .exe is rejected).
/// </summary>
public sealed class ProductImageStorage
{
    private static readonly Dictionary<string, string[]> AllowedTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".jpg"] = new[] { "image/jpeg" },
        [".jpeg"] = new[] { "image/jpeg" },
        [".png"] = new[] { "image/png" },
        [".webp"] = new[] { "image/webp" }
    };

    private readonly string _folder;
    private readonly LittleNestSettings _settings;

    public ProductImageStorage(IWebHostEnvironment environment, LittleNestSettings settings)
    {
        _settings = settings;
        _folder = Path.GetFullPath(Path.Combine(environment.WebRootPath, "images", "products"));
        Directory.CreateDirectory(_folder);
    }

    public string? Validate(IFormFile? file)
    {
        if (file == null || file.Length == 0)
        {
            return "Choose an image file to upload.";
        }

        if (file.Length > _settings.UploadMaxBytes)
        {
            return $"The image must be at most {_settings.UploadMaxBytes / (1024 * 1024.0):0.#} MB.";
        }

        var extension = Path.GetExtension(file.FileName);
        if (!AllowedTypes.TryGetValue(extension, out var contentTypes))
        {
            return "Only JPG, JPEG, PNG and WEBP images are allowed.";
        }

        if (!contentTypes.Contains(file.ContentType, StringComparer.OrdinalIgnoreCase))
        {
            return $"The file content type '{file.ContentType}' does not match its extension.";
        }

        return null;
    }

    /// <summary>Saves the file and returns its site-relative URL (/images/products/{name}), or an error.</summary>
    public async Task<(string? RelativeUrl, string? Error)> SaveAsync(IFormFile file, CancellationToken ct)
    {
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        var header = new byte[12];
        await using (var probe = file.OpenReadStream())
        {
            var read = await probe.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, ct);
            if (!HasValidSignature(extension, header.AsSpan(0, read)))
            {
                return (null, "The file is not a valid image of the declared type.");
            }
        }

        var fileName = $"{Guid.NewGuid():N}{extension}";
        var path = Path.Combine(_folder, fileName);
        await using (var target = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true))
        {
            await file.CopyToAsync(target, ct);
        }

        return ($"/images/products/{fileName}", null);
    }

    public void TryDelete(string relativeUrl)
    {
        var fileName = Path.GetFileName(relativeUrl);
        var path = Path.GetFullPath(Path.Combine(_folder, fileName));
        if (path.StartsWith(_folder + Path.DirectorySeparatorChar, StringComparison.Ordinal) && File.Exists(path))
        {
            File.Delete(path);
        }
    }

    private static bool HasValidSignature(string extension, ReadOnlySpan<byte> h) => extension switch
    {
        ".jpg" or ".jpeg" => h.Length >= 3 && h[0] == 0xFF && h[1] == 0xD8 && h[2] == 0xFF,
        ".png" => h.Length >= 8 && h[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }),
        ".webp" => h.Length >= 12 && h[..4].SequenceEqual("RIFF"u8) && h[8..12].SequenceEqual("WEBP"u8),
        _ => false
    };
}
