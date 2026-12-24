using System;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Kooshi;

/// <summary>
/// Builds a web view that cannot reach the network. Every request goes to a proxy that does not exist,
/// no name can be looked up, and requests for anything but local content are refused before that.
/// Nothing is cached on disk, and crash reports and SmartScreen are off, so Microsoft gets nothing.
/// </summary>
internal static class OfflineWebView
{
    private const string NoNetwork =
        "--proxy-server=127.0.0.1:9 --proxy-bypass-list=<-loopback> "
        + "--host-resolver-rules=\"MAP * ~NOTFOUND\" "
        + "--force-webrtc-ip-handling-policy=disable_non_proxied_udp "
        + "--disable-background-networking --disable-component-update --disable-domain-reliability "
        + "--disable-sync --no-pings";

    public static async Task<WebView2> Make(Control parent, string folder, Color background, int? testPort)
    {
        var view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = background };
        parent.Controls.Add(view);
        var arguments = testPort is null ? NoNetwork : $"{NoNetwork} --remote-debugging-port={testPort}";
        var options = new CoreWebView2EnvironmentOptions(arguments) { IsCustomCrashReportingEnabled = true };
        var environment = await CoreWebView2Environment.CreateAsync(null, folder, options);
        var controller = environment.CreateCoreWebView2ControllerOptions();
        controller.IsInPrivateModeEnabled = true;
        await view.EnsureCoreWebView2Async(environment, controller);

        var core = view.CoreWebView2;
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, request) =>
        {
            if (!IsLocal(request.Request.Uri))
                request.Response = environment.CreateWebResourceResponse(null, 403, "Offline", "");
        };
        core.PermissionRequested += (_, request) => request.State = CoreWebView2PermissionState.Deny;
        core.DownloadStarting += (_, download) => download.Cancel = true;

        core.Profile.PreferredColorScheme = CoreWebView2PreferredColorScheme.Dark;
        var settings = core.Settings;
        settings.IsReputationCheckingRequired = false;
        settings.AreBrowserAcceleratorKeysEnabled = false;
        settings.AreDevToolsEnabled = false;
        settings.IsStatusBarEnabled = false;
        settings.IsZoomControlEnabled = false;
        settings.IsPinchZoomEnabled = false;
        settings.IsSwipeNavigationEnabled = false;
        settings.IsBuiltInErrorPageEnabled = false;
        settings.IsGeneralAutofillEnabled = false;
        settings.IsPasswordAutosaveEnabled = false;
        return view;
    }

    private static bool IsLocal(string address) =>
        Uri.TryCreate(address, UriKind.Absolute, out var uri)
        && uri.Scheme is "file" or "data" or "blob" or "about";
}
