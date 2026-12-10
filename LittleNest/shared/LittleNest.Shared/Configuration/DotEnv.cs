namespace LittleNest.Shared.Configuration;

/// <summary>
/// Minimal .env loader. Values already present in the process environment always win,
/// so real deployment environments (containers, CI, hosting panels) override the file.
/// </summary>
public static class DotEnv
{
    public const string EnvFileVariable = "LITTLENEST_ENV_FILE";

    /// <summary>
    /// Loads the first .env found: $LITTLENEST_ENV_FILE, then the current directory and its parents,
    /// then the app base directory and its parents. Returns the loaded path, or null if none was found.
    /// </summary>
    public static string? Load()
    {
        var path = Locate();
        if (path == null)
        {
            return null;
        }

        foreach (var (key, value) in Parse(File.ReadAllLines(path)))
        {
            if (Environment.GetEnvironmentVariable(key) == null)
            {
                Environment.SetEnvironmentVariable(key, value);
            }
        }

        return path;
    }

    internal static string? Locate()
    {
        var explicitPath = Environment.GetEnvironmentVariable(EnvFileVariable);
        if (!string.IsNullOrWhiteSpace(explicitPath))
        {
            return File.Exists(explicitPath) ? Path.GetFullPath(explicitPath) : null;
        }

        foreach (var start in new[] { Directory.GetCurrentDirectory(), AppContext.BaseDirectory })
        {
            for (var dir = new DirectoryInfo(start); dir != null; dir = dir.Parent)
            {
                var candidate = Path.Combine(dir.FullName, ".env");
                if (File.Exists(candidate))
                {
                    return candidate;
                }
            }
        }

        return null;
    }

    internal static IEnumerable<KeyValuePair<string, string>> Parse(IEnumerable<string> lines)
    {
        foreach (var raw in lines)
        {
            var line = raw.Trim();
            if (line.Length == 0 || line.StartsWith('#'))
            {
                continue;
            }

            if (line.StartsWith("export ", StringComparison.Ordinal))
            {
                line = line["export ".Length..].TrimStart();
            }

            var separator = line.IndexOf('=');
            if (separator <= 0)
            {
                continue;
            }

            var key = line[..separator].Trim();
            var value = line[(separator + 1)..].Trim();

            if (value.Length >= 2 &&
                ((value[0] == '"' && value[^1] == '"') || (value[0] == '\'' && value[^1] == '\'')))
            {
                value = value[1..^1];
            }
            else
            {
                // Strip trailing inline comments for unquoted values: KEY=value # comment
                var hash = value.IndexOf(" #", StringComparison.Ordinal);
                if (hash >= 0)
                {
                    value = value[..hash].TrimEnd();
                }
            }

            yield return new KeyValuePair<string, string>(key, value);
        }
    }
}
