/** The Linux shell: shows the bundled page and gives it a place to keep its data. */
#include "links.h"
#include "offline.h"
#include "store.h"
#include "test.h"
#include <gtk/gtk.h>
#include <string.h>

/** The menu entry, the icon and the window find each other by this name. */
#define APP_ID "io.github.arashdma.kooshi"
#define MAXIMUM_LENGTH (100 * 1024 * 1024)

static GtkApplication *app;
static GtkWidget *window;
static WebKitWebView *view;
static char *data_folder;
static char *page_address;
static gboolean is_test;
static gboolean is_page_ready;
/** Backups opened from the file manager before the page was ready. */
static GQueue pending_backups = G_QUEUE_INIT;

static void show_problem(const char *title, const char *detail) {
  GtkWidget *dialog = gtk_message_dialog_new(window ? GTK_WINDOW(window) : NULL, GTK_DIALOG_MODAL,
                                             GTK_MESSAGE_WARNING, GTK_BUTTONS_NONE, "%s", title);
  gtk_window_set_title(GTK_WINDOW(dialog), "کوشی");
  gtk_message_dialog_format_secondary_text(GTK_MESSAGE_DIALOG(dialog), "%s", detail);
  gtk_dialog_add_button(GTK_DIALOG(dialog), "باشه", GTK_RESPONSE_OK);
  gtk_dialog_run(GTK_DIALOG(dialog));
  gtk_widget_destroy(dialog);
}

static gboolean is_page(const char *address) { return g_strcmp0(address, page_address) == 0; }

/** Opens the page with the state as it is saved now. */
static void load_page(void) {
  is_page_ready = FALSE;
  WebKitUserContentManager *content = webkit_web_view_get_user_content_manager(view);
  webkit_user_content_manager_remove_all_scripts(content);
  g_autofree char *state = store_load(data_folder);
  if (state) {
    g_autofree char *source = g_strconcat("window.__KOOSH__ = ", state, NULL);
    WebKitUserScript *script =
        webkit_user_script_new(source, WEBKIT_USER_CONTENT_INJECT_TOP_FRAME,
                               WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, NULL, NULL);
    webkit_user_content_manager_add_script(content, script);
    webkit_user_script_unref(script);
  }
  webkit_web_view_load_uri(view, page_address);
}

static void open_pending_backups(void) {
  GFile *file;
  while (is_page_ready && (file = g_queue_pop_head(&pending_backups))) {
    g_autofree char *name = g_file_get_basename(file);
    g_autofree char *content = NULL;
    gsize length = 0;
    g_autoptr(GFileInfo) info = g_file_query_info(file, G_FILE_ATTRIBUTE_STANDARD_SIZE, 0, NULL, NULL);
    gboolean is_read = info && g_file_info_get_size(info) <= MAXIMUM_LENGTH &&
                       g_file_load_contents(file, NULL, &content, &length, NULL, NULL) &&
                       g_utf8_validate(content, length, NULL);
    g_object_unref(file);
    if (!is_read) {
      show_problem("این فایل باز نشد.", name);
      continue;
    }
    GVariantDict values;
    g_variant_dict_init(&values, NULL);
    g_variant_dict_insert(&values, "name", "s", name);
    g_variant_dict_insert(&values, "content", "s", content);
    // The page sets the function once it has started.
    webkit_web_view_call_async_javascript_function(
        view,
        "for (let i = 0; i < 100 && !window.openKooshiFile; i++) await new Promise((r) => setTimeout(r, 50));"
        "window.openKooshiFile(name, content)",
        -1, g_variant_dict_end(&values), NULL, NULL, NULL, NULL, NULL);
  }
}

static void export_backup(const char *name, const char *data) {
  g_autoptr(GtkFileChooserNative) dialog =
      gtk_file_chooser_native_new("نسخه‌ی پشتیبان", GTK_WINDOW(window), GTK_FILE_CHOOSER_ACTION_SAVE,
                                  "ذخیره کن", "بی‌خیال");
  GtkFileChooser *chooser = GTK_FILE_CHOOSER(dialog);
  g_autofree char *safe_name = g_path_get_basename(name);
  gtk_file_chooser_set_current_name(chooser, safe_name);
  gtk_file_chooser_set_do_overwrite_confirmation(chooser, TRUE);
  if (gtk_native_dialog_run(GTK_NATIVE_DIALOG(dialog)) != GTK_RESPONSE_ACCEPT) return;
  g_autofree char *path = gtk_file_chooser_get_filename(chooser);
  g_autoptr(GError) error = NULL;
  if (path && store_write(path, data, &error))
    webkit_web_view_evaluate_javascript(view, "window.onKooshiBackup?.()", -1, NULL, NULL, NULL, NULL, NULL);
  else show_problem("پشتیبان ذخیره نشد.", error ? error->message : name);
}

typedef struct {
  char *name, *data;
} Backup;

/** A dialog may not open while the web view waits for its message to be handled. */
static gboolean export_later(gpointer pointer) {
  Backup *backup = pointer;
  if (view) export_backup(backup->name, backup->data);
  g_free(backup->name);
  g_free(backup->data);
  g_free(backup);
  return G_SOURCE_REMOVE;
}

static char *text_of(JSCValue *message, const char *key) {
  g_autoptr(JSCValue) value = jsc_value_object_get_property(message, key);
  return jsc_value_is_string(value) ? jsc_value_to_string(value) : NULL;
}

static void on_message(WebKitUserContentManager *content, WebKitJavascriptResult *result, gpointer unused) {
  JSCValue *message = webkit_javascript_result_get_js_value(result);
  if (!is_page(webkit_web_view_get_uri(view)) || !jsc_value_is_object(message)) return;
  g_autofree char *type = text_of(message, "type");
  g_autofree char *data = text_of(message, "data");
  if (!data || strlen(data) > MAXIMUM_LENGTH || !store_is_json_object(data)) return;
  if (g_strcmp0(type, "save") == 0) {
    g_autoptr(GError) error = NULL;
    if (!store_save(data_folder, data, &error)) show_problem("داده ذخیره نشد.", error->message);
  } else if (g_strcmp0(type, "export") == 0) {
    char *name = text_of(message, "name");
    Backup *backup = g_new(Backup, 1);
    backup->name = name ? name : g_strdup("backup.kooshi");
    backup->data = g_steal_pointer(&data);
    g_idle_add(export_later, backup);
  }
}

/** Only our own page may open here. A link the user clicked goes to the browser. */
static gboolean on_policy(WebKitWebView *_, WebKitPolicyDecision *decision, WebKitPolicyDecisionType type,
                          gpointer unused) {
  if (type == WEBKIT_POLICY_DECISION_TYPE_RESPONSE) return FALSE;
  WebKitNavigationAction *action =
      webkit_navigation_policy_decision_get_navigation_action(WEBKIT_NAVIGATION_POLICY_DECISION(decision));
  const char *address = webkit_uri_request_get_uri(webkit_navigation_action_get_request(action));
  // A reload would bring back the state from when the page was first opened.
  gboolean is_reload = webkit_navigation_action_get_navigation_type(action) == WEBKIT_NAVIGATION_TYPE_RELOAD;
  if (type == WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION && is_page(address) && !is_reload) {
    webkit_policy_decision_use(decision);
    return TRUE;
  }
  if (webkit_navigation_action_is_user_gesture(action)) links_open(address);
  webkit_policy_decision_ignore(decision);
  return TRUE;
}

/** Leaves copy, paste and the like, and takes out reload and other browser items. */
static gboolean on_context_menu(WebKitWebView *_, WebKitContextMenu *menu, GdkEvent *event,
                                WebKitHitTestResult *hit, gpointer unused) {
  g_autoptr(GList) items = g_list_copy(webkit_context_menu_get_items(menu));
  for (GList *item = items; item; item = item->next)
    switch (webkit_context_menu_item_get_stock_action(item->data)) {
    case WEBKIT_CONTEXT_MENU_ACTION_CUT:
    case WEBKIT_CONTEXT_MENU_ACTION_COPY:
    case WEBKIT_CONTEXT_MENU_ACTION_PASTE:
    case WEBKIT_CONTEXT_MENU_ACTION_DELETE:
    case WEBKIT_CONTEXT_MENU_ACTION_SELECT_ALL:
      break;
    default:
      webkit_context_menu_remove(menu, item->data);
    }
  return webkit_context_menu_get_n_items(menu) == 0;
}

static gboolean on_permission(WebKitWebView *_, WebKitPermissionRequest *request, gpointer unused) {
  webkit_permission_request_deny(request);
  return TRUE;
}

static void on_load(WebKitWebView *_, WebKitLoadEvent event, gpointer unused) {
  if (event != WEBKIT_LOAD_FINISHED) return;
  is_page_ready = TRUE;
  gtk_widget_grab_focus(GTK_WIDGET(view));
  open_pending_backups();
}

static void on_crash(WebKitWebView *_, WebKitWebProcessTerminationReason reason, gpointer unused) {
  load_page();
}

static void on_view(GObject *source, GAsyncResult *result, gpointer unused) {
  g_autoptr(GError) error = NULL;
  view = offline_view_finish(result, &error);
  if (!view) {
    show_problem("کوشی باز نشد.", error->message);
    g_application_quit(G_APPLICATION(app));
    return;
  }
  // Closed before it was there.
  if (!window) return;
  const GdkRGBA background = {15 / 255.0, 15 / 255.0, 14 / 255.0, 1};
  webkit_web_view_set_background_color(view, &background);
  WebKitUserContentManager *content = webkit_web_view_get_user_content_manager(view);
  g_signal_connect(content, "script-message-received::koosh", G_CALLBACK(on_message), NULL);
  webkit_user_content_manager_register_script_message_handler(content, "koosh");
  g_signal_connect(view, "decide-policy", G_CALLBACK(on_policy), NULL);
  g_signal_connect(view, "context-menu", G_CALLBACK(on_context_menu), NULL);
  g_signal_connect(view, "permission-request", G_CALLBACK(on_permission), NULL);
  g_signal_connect(view, "load-changed", G_CALLBACK(on_load), NULL);
  g_signal_connect(view, "web-process-terminated", G_CALLBACK(on_crash), NULL);
  gtk_container_add(GTK_CONTAINER(window), GTK_WIDGET(view));
  gtk_widget_show(GTK_WIDGET(view));
  load_page();
  if (is_test) test_listen(view);
}

/** A second start only brings the window to the front. */
static void on_activate(GApplication *_, gpointer unused) {
  if (window) {
    gtk_window_present(GTK_WINDOW(window));
    return;
  }
  g_object_set(gtk_settings_get_default(), "gtk-application-prefer-dark-theme", TRUE, NULL);
  window = gtk_application_window_new(app);
  gtk_window_set_title(GTK_WINDOW(window), "کوشی");
  gtk_window_set_icon_name(GTK_WINDOW(window), APP_ID);
  gtk_window_set_default_size(GTK_WINDOW(window), 1280, 820);
  gtk_widget_set_size_request(window, 560, 560);
  g_signal_connect(window, "destroy", G_CALLBACK(gtk_widget_destroyed), &window);
  gtk_widget_show(window);
  g_autoptr(GError) error = NULL;
  if (!store_prepare(data_folder, &error)) {
    show_problem("پوشه‌ی داده‌ی کوشی باز نشد.", error->message);
    g_application_quit(G_APPLICATION(app));
    return;
  }
  offline_view_new(data_folder, on_view, NULL);
}

static void on_open(GApplication *_, GFile **files, int count, const char *hint, gpointer unused) {
  for (int i = 0; i < count; i++) {
    g_autofree char *name = g_file_get_basename(files[i]);
    g_autofree char *lower = name ? g_ascii_strdown(name, -1) : NULL;
    if (lower && g_str_has_suffix(lower, ".kooshi"))
      g_queue_push_tail(&pending_backups, g_object_ref(files[i]));
  }
  on_activate(NULL, NULL);
  open_pending_backups();
}

/**
 * Opens the window, or hands a backup file to the window that is already open.
 * `--test FOLDER` keeps the data somewhere else and lets a test talk to the page.
 */
int main(int count, char **arguments) {
  is_test = count >= 3 && strcmp(arguments[1], "--test") == 0;
  data_folder = is_test ? g_canonicalize_filename(arguments[2], NULL)
                        : g_build_filename(g_get_user_data_dir(), "kooshi", NULL);
  if (is_test) {
    arguments[2] = arguments[0];
    arguments += 2;
    count -= 2;
  }
  links_prepare();
  gboolean is_offline = offline_enter();

  // With some of NVIDIA's drivers, the fast way to draw leaves the window empty.
  if (g_file_test("/proc/driver/nvidia/version", G_FILE_TEST_EXISTS))
    g_setenv("WEBKIT_DISABLE_DMABUF_RENDERER", "1", FALSE);
  g_set_prgname(APP_ID);
  g_set_application_name("کوشی");
  if (!is_offline) {
    if (gtk_init_check(&count, &arguments))
      show_problem("کوشی باز نشد.", "این لینوکس نذاشت اینترنت کوشی رو ببندم، منم بدون اون باز نمی‌شم.");
    return 1;
  }
  g_autofree char *program = g_file_read_link("/proc/self/exe", NULL);
  g_autofree char *home = g_path_get_dirname(program);
  g_autofree char *page = g_build_filename(home, "index.html", NULL);
  page_address = g_filename_to_uri(page, NULL, NULL);

  app = gtk_application_new(is_test ? APP_ID ".test" : APP_ID, G_APPLICATION_HANDLES_OPEN);
  g_signal_connect(app, "activate", G_CALLBACK(on_activate), NULL);
  g_signal_connect(app, "open", G_CALLBACK(on_open), NULL);
  return g_application_run(G_APPLICATION(app), count, arguments);
}
