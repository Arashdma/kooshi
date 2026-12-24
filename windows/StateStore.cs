using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;

namespace Kooshi;

/// <summary>Keeps the app's data in one JSON file in the user's own folder, plus a copy per day.</summary>
internal sealed class StateStore(string folder)
{
    private const int BackupsToKeep = 7;
    private string StateFile => Path.Combine(folder, "state.json");

    /// <summary>What the web view needs on disk. Nothing of the user is in it.</summary>
    public string WebViewFolder => Path.Combine(folder, "WebView");

    public void Prepare()
    {
        Directory.CreateDirectory(folder);

        // Always the Gregorian date: Windows may be set to another calendar.
        var today = DateTime.Now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var backup = Path.Combine(folder, $"state-{today}.json");
        if (File.Exists(StateFile) && !File.Exists(backup)) File.Copy(StateFile, backup);

        var old = Directory.GetFiles(folder, "state-*.json")
            .OrderByDescending(name => name, StringComparer.Ordinal)
            .Skip(BackupsToKeep);
        foreach (var file in old) File.Delete(file);
    }

    /// <summary>The saved JSON, or null when there is none or it is damaged beyond parsing.</summary>
    public string? Load()
    {
        try
        {
            var json = File.ReadAllText(StateFile, Encoding.UTF8);
            return IsJsonObject(json) ? json : null;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            return null;
        }
    }

    /// <summary>Writes beside the old file and then swaps them, so a power cut cannot leave half a file.</summary>
    public void Save(string json)
    {
        var fresh = StateFile + ".new";
        using (var stream = new FileStream(fresh, FileMode.Create, FileAccess.Write))
        {
            var bytes = new UTF8Encoding(false).GetBytes(json);
            stream.Write(bytes, 0, bytes.Length);
            stream.Flush(flushToDisk: true);
        }
        if (File.Exists(StateFile)) File.Replace(fresh, StateFile, null);
        else File.Move(fresh, StateFile);
    }

    public static bool IsJsonObject(string json) => ParseObject(json) is not null;

    public static Dictionary<string, object>? ParseObject(string json)
    {
        try
        {
            return Json.DeserializeObject(json) as Dictionary<string, object>;
        }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        {
            return null;
        }
    }

    /// <summary>A JavaScript string literal.</summary>
    public static string Quote(string text) => Json.Serialize(text);

    private static JavaScriptSerializer Json => new() { MaxJsonLength = int.MaxValue };
}
