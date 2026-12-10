using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace LittleNest.Shared.Json;

/// <summary>One JSON contract for both services: camelCase, enums as strings, ISO 8601 UTC dates.</summary>
public static class LittleNestJson
{
    public static JsonSerializerOptions Options { get; } = Configure(new JsonSerializerOptions(JsonSerializerDefaults.Web));

    public static JsonSerializerOptions Configure(JsonSerializerOptions options)
    {
        options.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
        options.DictionaryKeyPolicy = JsonNamingPolicy.CamelCase;
        options.DefaultIgnoreCondition = JsonIgnoreCondition.Never;
        if (!options.Converters.Any(c => c is JsonStringEnumConverter))
        {
            options.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false));
        }

        if (!options.Converters.Any(c => c is UtcDateTimeConverter))
        {
            options.Converters.Add(new UtcDateTimeConverter());
        }

        return options;
    }
}

/// <summary>
/// SQL Server datetime/datetime2 columns come back from EF with Kind=Unspecified. Both services store UTC,
/// so DateTime values are always written as ISO 8601 UTC with a trailing 'Z' (e.g. 2026-12-09T21:30:00.000Z)
/// and incoming values are normalised to UTC.
/// </summary>
public sealed class UtcDateTimeConverter : JsonConverter<DateTime>
{
    public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var text = reader.GetString();
        if (text == null || !DateTime.TryParse(text, CultureInfo.InvariantCulture,
                DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var value))
        {
            throw new JsonException($"'{text}' is not a valid ISO 8601 date-time.");
        }

        return DateTime.SpecifyKind(value, DateTimeKind.Utc);
    }

    public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options)
    {
        var utc = value.Kind switch
        {
            DateTimeKind.Local => value.ToUniversalTime(),
            DateTimeKind.Unspecified => DateTime.SpecifyKind(value, DateTimeKind.Utc),
            _ => value
        };
        writer.WriteStringValue(utc.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture));
    }
}
