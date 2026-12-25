package io.github.arashdma.kooshi;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;
import org.json.JSONException;
import org.json.JSONObject;

/** The Android shell: shows the bundled page and gives it a place to keep its data. */
public final class MainActivity extends Activity {
    private static final String PAGE = "file:///android_asset/index.html";
    private static final int MAXIMUM_FILE_SIZE = 50 * 1024 * 1024;
    /** The oldest web view that Kooshi was tried on. Phones update it apart from Android. */
    private static final int OLDEST_WEB_VIEW = 113;
    private static final int PICK_FILES = 1;
    private static final int SAVE_BACKUP = 2;
    private static final int UNLOCK = 3;
    private static final int CHANGE_LOCK = 4;
    /** Long enough to pick a file or look at the bank's app. */
    private static final long STAYS_OPEN = 60_000;

    private StateStore store;
    private FrameLayout frame;
    private AppLock lock;
    private WebView webView;
    private boolean isPageReady;
    /** Files shared with Kooshi before the page was ready. */
    private final Queue<Uri> pendingFiles = new ArrayDeque<>();
    private ValueCallback<Uri[]> filesChosen;
    private String pendingBackup;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        store = new StateStore(getFilesDir());
        store.prepare();
        frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.canvas));
        // The page keeps clear of the status bar, the navigation bar and the keyboard.
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets edges = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            }
            return view.onApplyWindowInsets(insets);
        });
        if (Build.VERSION.SDK_INT < 30) frame.setFitsSystemWindows(true);
        lock = new AppLock(this, frame, UNLOCK, CHANGE_LOCK, STAYS_OPEN);
        setContentView(lock.view());
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher()
                .registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        if (!hasRecentWebView()) {
            showAlert(getString(R.string.old_web_view), getString(R.string.old_web_view_detail));
            return;
        }
        openPage();
        if (saved == null) receive(getIntent());
    }

    private static boolean hasRecentWebView() {
        PackageInfo info = WebView.getCurrentWebViewPackage();
        if (info == null || info.versionName == null) return false;
        try {
            return Integer.parseInt(info.versionName.split("\\.")[0]) >= OLDEST_WEB_VIEW;
        } catch (NumberFormatException error) {
            // A maker with its own way of counting: let it try.
            return true;
        }
    }

    /** A new web view each time, because one whose process has ended cannot be used again. */
    private void openPage() {
        isPageReady = false;
        boolean isDebug = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(isDebug);
        webView = new WebView(this);
        webView.setBackgroundColor(getColor(R.color.canvas));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setTextZoom(100);
        webView.addJavascriptInterface(new Bridge(), "KooshiAndroid");
        webView.setWebViewClient(new Client());
        webView.setWebChromeClient(new FilePicker());
        frame.removeAllViews();
        frame.addView(webView);
        webView.loadUrl(PAGE);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (webView != null) receive(intent);
    }

    /** Up to Android 12. Later ones use the callback from onCreate. */
    @Override
    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    private void goBack() {
        if (lock.isClosed()) {
            moveTaskToBack(true);
            return;
        }
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript("!!window.goBackInKooshi?.()", (wentBack) -> {
            if (!"true".equals(wentBack)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onStart() {
        super.onStart();
        lock.onStart();
    }

    @Override
    protected void onStop() {
        lock.onStop();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }

    /* ------------------------------- Files in ------------------------------ */

    private void receive(Intent intent) {
        // Android repeats an old share when Kooshi is opened again from the list of recent apps.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        if (Intent.ACTION_VIEW.equals(intent.getAction())) {
            if (intent.getData() != null) pendingFiles.add(intent.getData());
        } else {
            List<Uri> files = filesIn(intent.getClipData());
            pendingFiles.addAll(files.isEmpty() ? filesIn(intent) : files);
        }
        openPendingFiles();
    }

    private static List<Uri> filesIn(ClipData clip) {
        List<Uri> files = new ArrayList<>();
        for (int i = 0; clip != null && i < clip.getItemCount(); i++)
            if (clip.getItemAt(i).getUri() != null) files.add(clip.getItemAt(i).getUri());
        return files;
    }

    /** Where apps that do not fill the clip put their files. */
    @SuppressWarnings("deprecation")
    private static List<Uri> filesIn(Intent intent) {
        List<Uri> files = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            Uri file = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (file != null) files.add(file);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
            List<Uri> several = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (several != null) files.addAll(several);
        }
        return files;
    }

    private void openPendingFiles() {
        while (isPageReady && !pendingFiles.isEmpty()) {
            Uri file = pendingFiles.remove();
            // Only what another app hands over; never this app's own files.
            if (!"content".equals(file.getScheme())) continue;
            String name = nameOf(file);
            try (InputStream stream = getContentResolver().openInputStream(file)) {
                String content = Base64.encodeToString(readAll(stream), Base64.NO_WRAP);
                webView.evaluateJavascript(
                    // The page has loaded, but may still be drawing for the first time.
                    "(async (name, content) => {"
                        + "for (let i = 0; i < 200 && !window.openKooshiBytes; i++) await new Promise((r) => setTimeout(r, 50));"
                        + "window.openKooshiBytes(name, content);"
                        + "})(" + JSONObject.quote(name) + ", \"" + content + "\")", null);
            } catch (IOException | SecurityException error) {
                showAlert(getString(R.string.cannot_open), name);
            }
        }
    }

    private String nameOf(Uri file) {
        String[] column = {OpenableColumns.DISPLAY_NAME};
        try (Cursor cursor = getContentResolver().query(file, column, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && cursor.getString(0) != null)
                return cursor.getString(0);
        } catch (RuntimeException ignored) {
            // Some apps do not answer; the address has a name too.
        }
        return String.valueOf(file.getLastPathSegment());
    }

    private static byte[] readAll(InputStream stream) throws IOException {
        if (stream == null) throw new IOException("empty");
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] part = new byte[64 * 1024];
        for (int size; (size = stream.read(part)) != -1; ) {
            bytes.write(part, 0, size);
            if (bytes.size() > MAXIMUM_FILE_SIZE) throw new IOException("too big");
        }
        return bytes.toByteArray();
    }

    /* ------------------------------ Files out ------------------------------ */

    private void export(String data, String name) {
        pendingBackup = data;
        startActivityForResult(
            new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream")
                .putExtra(Intent.EXTRA_TITLE, name),
            SAVE_BACKUP);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent answer) {
        super.onActivityResult(request, result, answer);
        if (request == UNLOCK) lock.onAnswer(result == RESULT_OK);
        if (request == CHANGE_LOCK && lock.onChange(result == RESULT_OK)) tellLock();
        boolean isDone = result == RESULT_OK && answer != null;
        if (request == PICK_FILES && filesChosen != null) {
            List<Uri> files = isDone ? filesIn(answer.getClipData()) : new ArrayList<>();
            if (isDone && files.isEmpty() && answer.getData() != null) files.add(answer.getData());
            // The web view waits for an answer, also when nothing was chosen.
            filesChosen.onReceiveValue(files.isEmpty() ? null : files.toArray(new Uri[0]));
            filesChosen = null;
        }
        if (request == SAVE_BACKUP && pendingBackup != null) {
            if (isDone && answer.getData() != null) write(pendingBackup, answer.getData());
            pendingBackup = null;
        }
    }

    private void write(String data, Uri file) {
        try (OutputStream stream = getContentResolver().openOutputStream(file, "wt")) {
            if (stream == null) throw new IOException("closed");
            stream.write(data.getBytes(StandardCharsets.UTF_8));
            webView.evaluateJavascript("window.onKooshiBackup?.()", null);
        } catch (IOException | SecurityException error) {
            showAlert(getString(R.string.cannot_save_backup), error.getLocalizedMessage());
        }
    }

    private void tellLock() {
        if (webView != null) webView.evaluateJavascript("window.onKooshiLock?.(" + lock.isOn() + ")", null);
    }

    private void showAlert(String title, String detail) {
        new AlertDialog.Builder(this)
            .setTitle(title)
            .setMessage(detail)
            .setPositiveButton(R.string.fine, null)
            .show();
    }

    /* ------------------------------- The page ------------------------------ */

    /** What the page can call. Android runs these on another thread. */
    private final class Bridge {
        @JavascriptInterface
        public String load() {
            return store.load();
        }

        @JavascriptInterface
        public boolean isLocked() {
            return lock.isOn();
        }

        @JavascriptInterface
        public void setLocked(boolean isOn) {
            runOnUiThread(() -> {
                if (!lock.change(isOn)) showAlert(getString(R.string.no_screen_lock), getString(R.string.no_screen_lock_detail));
            });
        }

        @JavascriptInterface
        public void postMessage(String json) {
            try {
                JSONObject message = new JSONObject(json);
                String data = message.getString("data");
                if (!StateStore.isJsonObject(data)) return;
                switch (message.getString("type")) {
                    case "save":
                        store.save(data);
                        break;
                    case "export":
                        String name = message.optString("name", "backup.kooshi");
                        runOnUiThread(() -> export(data, name));
                        break;
                    default:
                        break;
                }
            } catch (JSONException error) {
                // Not from our page.
            } catch (IOException error) {
                runOnUiThread(() -> showAlert(getString(R.string.cannot_save), error.getLocalizedMessage()));
            }
        }
    }

    private final class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (request.hasGesture()) ExternalLink.open(MainActivity.this, request.getUrl());
            return true;
        }

        /** Android refuses the network already. This refuses it once more. */
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String scheme = String.valueOf(request.getUrl().getScheme());
            return scheme.startsWith("http")
                ? new WebResourceResponse("text/plain", "utf-8", 403, "Offline", null, new ByteArrayInputStream(new byte[0]))
                : null;
        }

        @Override
        public void onPageFinished(WebView view, String address) {
            isPageReady = true;
            openPendingFiles();
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            view.destroy();
            openPage();
            return true;
        }
    }

    private final class FilePicker extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(
            WebView view, ValueCallback<Uri[]> answer, FileChooserParams parameters) {
            if (filesChosen != null) filesChosen.onReceiveValue(null);
            filesChosen = answer;
            // Banks and messengers give these files all kinds of types, so the page judges them.
            startActivityForResult(
                new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true),
                PICK_FILES);
            return true;
        }
    }
}
