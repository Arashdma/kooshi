using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace Kooshi;

internal static class Program
{
    private const string WebViewDownload = "https://developer.microsoft.com/microsoft-edge/webview2/";

    /// <summary>
    /// Opens the window, or hands a backup file to the window that is already open.
    /// <c>--test FOLDER PORT</c> keeps the data somewhere else and lets a test look at the page.
    /// </summary>
    [STAThread]
    private static void Main(string[] args)
    {
        // Windows closes a program that fails without a word, so say what went wrong first.
        AppDomain.CurrentDomain.UnhandledException += (_, failure) =>
        {
            Alert.Show("کوشی به مشکل خورد و بسته می‌شه.", $"{failure.ExceptionObject}");
            Environment.Exit(1);
        };

        var folder = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Kooshi");
        int? testPort = null;
        var isTest = args.Length >= 3 && args[0] == "--test";
        if (isTest)
        {
            folder = Path.GetFullPath(args[1]);
            testPort = int.Parse(args[2], CultureInfo.InvariantCulture);
            args = args.Skip(3).ToArray();
        }
        var backup = args.FirstOrDefault(MainWindow.IsBackup);

        // Two windows would overwrite each other's data. The installer looks for this name too.
        using var mutex = new Mutex(true, isTest ? "Kooshi-Test" : "Kooshi", out var isFirst);
        if (!isFirst)
        {
            RunningWindow.Show(backup is null ? "" : Path.GetFullPath(backup));
            return;
        }

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        if (!HasWebView())
        {
            const string question =
                "کوشی به WebView2 مایکروسافت نیاز داره که روی این ویندوز نیست. صفحه‌ی دانلودش باز بشه؟";
            if (Alert.Ask(question)) Process.Start(WebViewDownload);
            return;
        }
        var store = new StateStore(folder);
        try
        {
            store.Prepare();
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            Alert.Show("پوشه‌ی داده‌ی کوشی باز نشد.", error.Message);
            return;
        }
        Application.Run(new MainWindow(store, backup, testPort));
    }

    private static bool HasWebView()
    {
        try
        {
            return !string.IsNullOrEmpty(CoreWebView2Environment.GetAvailableBrowserVersionString());
        }
        catch (WebView2RuntimeNotFoundException)
        {
            return false;
        }
    }
}
