namespace LittleNest.Shared.Tests;

internal static class TestEnv
{
    public static Dictionary<string, string?> Valid() => new()
    {
        ["LITTLENEST_JWT_ISSUER"] = "littlenest-identity",
        ["LITTLENEST_JWT_AUDIENCE"] = "littlenest-api",
        ["LITTLENEST_JWT_SECRET"] = new string('s', 48),
        ["LITTLENEST_INTERNAL_API_KEY"] = new string('k', 64),
        ["LITTLENEST_DB_CONNECTION"] = "Server=localhost,1433;Database=LittleNestDB;User Id=sa;Password=x;TrustServerCertificate=True",
        ["LITTLENEST_IDENTITY_BASE_URL"] = "http://localhost:5101",
        ["LITTLENEST_COMMERCE_BASE_URL"] = "http://localhost:5102",
        ["LITTLENEST_CORS_ALLOWED_ORIGINS"] = "http://localhost:5173, http://127.0.0.1:5173"
    };

    public static Func<string, string?> Getter(Dictionary<string, string?> values) =>
        key => values.TryGetValue(key, out var v) ? v : null;
}
