using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Kooshi;

/// <summary>The Windows shell: shows the bundled page and gives it a place to keep its data.</summary>
internal sealed class MainWindow : Form
{
    /// <summary>Also how a second copy finds this window.</summary>
    public const string Title = "کوشی | Kooshi";
    private const int MaximumMessageLength = 100 * 1024 * 1024;
    private static readonly Color Background = Color.FromArgb(15, 15, 14);
    private static readonly Uri Page = new(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "index.html"));

    private readonly StateStore store;
    private readonly int? testPort;
    /// <summary>Backups opened from Explorer before the page was ready.</summary>
    private readonly Queue<string> pendingBackups = new();
    private WebView2? view;
    private string? stateScript;
    private bool isPageReady;

    public MainWindow(StateStore store, string? backup, int? testPort)
    {
        this.store = store;
        this.testPort = testPort;
        if (backup is not null) pendingBackups.Enqueue(backup);
        Text = Title;
        Icon = new Icon(typeof(MainWindow).Assembly.GetManifestResourceStream("icon")!);
        BackColor = Background;
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(560, 560);
        ClientSize = new Size(1280, 820);
    }

    public static bool IsBackup(string path) =>
        path.EndsWith(".kooshi", StringComparison.OrdinalIgnoreCase);

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        // A dark title bar, in our own black where Windows allows it. Older versions ignore this.
        SetAttribute(20, 1);
        SetAttribute(35, ColorTranslator.ToWin32(Background));

        void SetAttribute(int attribute, int value) =>
            DwmSetWindowAttribute(Handle, attribute, ref value, sizeof(int));
    }

    protected override async void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        // On a small screen the window fills it.
        var screen = Screen.FromControl(this).WorkingArea;
        if (Width > screen.Width || Height > screen.Height) WindowState = FormWindowState.Maximized;
        try
        {
            view = await OfflineWebView.Make(this, store.WebViewFolder, Background, testPort);
        }
        catch (Exception error) when (!IsDisposed)
        {
            Alert.Show("کوشی باز نشد.", error.Message);
            Close();
            return;
        }
        catch (Exception)
        {
            return;
        }
        var core = view.CoreWebView2;
        core.WebMessageReceived += (_, message) => Receive(message);
        core.NavigationStarting += (_, navigation) => Decide(navigation);
        core.NavigationCompleted += (_, _) =>
        {
            isPageReady = true;
            view.Focus();
            OpenPendingBackups();
        };
        core.NewWindowRequested += (_, request) =>
        {
            request.Handled = true;
            if (request.IsUserInitiated) ExternalLink.Open(request.Uri);
        };
        core.ContextMenuRequested += (_, menu) => KeepEditingItems(menu.MenuItems);
        core.ProcessFailed += (_, failure) =>
        {
            if (failure.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
                BeginInvoke(LoadPage);
        };
        LoadPage();
    }

    protected override void WndProc(ref Message message)
    {
        if (RunningWindow.ReadFile(message) is { } file)
        {
            message.Result = new IntPtr(1);
            if (IsBackup(file)) pendingBackups.Enqueue(file);
            // The other copy waits for this message to end, so do the work after it.
            BeginInvoke(OpenPendingBackups);
            return;
        }
        base.WndProc(ref message);
    }

    /// <summary>Opens the page with the state as it is saved now.</summary>
    private async void LoadPage()
    {
        if (view?.CoreWebView2 is not { } core) return;
        isPageReady = false;
        if (stateScript is not null) core.RemoveScriptToExecuteOnDocumentCreated(stateScript);
        stateScript = store.Load() is { } state
            ? await core.AddScriptToExecuteOnDocumentCreatedAsync($"window.__KOOSH__ = {state}")
            : null;
        core.Navigate(Page.AbsoluteUri);
    }

    /// <summary>Only our own page may open here. A link the user clicked goes to the browser.</summary>
    private void Decide(CoreWebView2NavigationStartingEventArgs navigation)
    {
        // A reload would bring back the state from when the page was first opened.
        if (IsPage(navigation.Uri) && navigation.NavigationKind != CoreWebView2NavigationKind.Reload) return;
        navigation.Cancel = true;
        if (navigation.IsUserInitiated) ExternalLink.Open(navigation.Uri);
    }

    /// <summary>Compares paths, because the web view may write Persian folder names differently.</summary>
    private static bool IsPage(string address) =>
        Uri.TryCreate(address, UriKind.Absolute, out var uri)
        && uri.IsFile
        && string.Equals(uri.LocalPath, Page.LocalPath, StringComparison.OrdinalIgnoreCase);

    /// <summary>Leaves copy, paste and the like, and takes out reload, print and other browser items.</summary>
    private static void KeepEditingItems(IList<CoreWebView2ContextMenuItem> items)
    {
        for (var i = items.Count - 1; i >= 0; i--)
            if (items[i].Name is not ("undo" or "redo" or "cut" or "copy" or "paste" or "selectAll"))
                items.RemoveAt(i);
    }

    private void Receive(CoreWebView2WebMessageReceivedEventArgs message)
    {
        if (!IsPage(message.Source)) return;
        var json = message.WebMessageAsJson;
        if (json.Length > MaximumMessageLength || StateStore.ParseObject(json) is not { } body) return;
        if (!body.TryGetValue("data", out var value) || value is not string data) return;
        if (!StateStore.IsJsonObject(data)) return;
        body.TryGetValue("type", out var type);
        switch (type as string)
        {
            case "save":
                TryToWrite("داده ذخیره نشد.", () => store.Save(data));
                break;
            case "export":
                // A dialog may not open while the web view waits for this handler.
                var name = body.TryGetValue("name", out var n) && n is string s ? s : "backup.kooshi";
                BeginInvoke(() => Export(data, name));
                break;
        }
    }

    private void Export(string data, string name)
    {
        using var dialog = new SaveFileDialog
        {
            FileName = Path.GetFileName(name),
            Filter = "Kooshi|*.kooshi",
            DefaultExt = "kooshi",
        };
        if (dialog.ShowDialog(this) != DialogResult.OK) return;
        TryToWrite(
            "پشتیبان ذخیره نشد.",
            () =>
            {
                File.WriteAllText(dialog.FileName, data, new UTF8Encoding(false));
                _ = view?.CoreWebView2.ExecuteScriptAsync("window.onKooshiBackup?.()");
            });
    }

    private async void OpenPendingBackups()
    {
        while (isPageReady && view is not null && pendingBackups.Count > 0)
        {
            var path = pendingBackups.Dequeue();
            string content;
            try
            {
                if (new FileInfo(path).Length > MaximumMessageLength) throw new IOException(path);
                content = File.ReadAllText(path, Encoding.UTF8);
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException)
            {
                Alert.Show("این فایل باز نشد.", Path.GetFileName(path));
                continue;
            }
            // The page sets the function once it has started.
            await view.CoreWebView2.ExecuteScriptAsync(
                $$"""
                (async (name, content) => {
                  for (let i = 0; i < 100 && !window.openKooshiFile; i++) await new Promise((r) => setTimeout(r, 50))
                  window.openKooshiFile(name, content)
                })({{StateStore.Quote(Path.GetFileName(path))}}, {{StateStore.Quote(content)}})
                """);
        }
    }

    private static void TryToWrite(string problem, Action write)
    {
        try
        {
            write();
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            Alert.Show(problem, error.Message);
        }
    }

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
}
