#include "offline.h"
#include <errno.h>
#include <linux/audit.h>
#include <linux/filter.h>
#include <linux/seccomp.h>
#include <stddef.h>
#include <sys/prctl.h>
#include <sys/socket.h>
#include <sys/syscall.h>

#if defined(__x86_64__)
#define ARCHITECTURE AUDIT_ARCH_X86_64
/** The same calls are there once more for 32-bit pointers, with this bit in their number. */
#define FIRST_FOREIGN_CALL 0x40000000
#elif defined(__aarch64__)
#define ARCHITECTURE AUDIT_ARCH_AARCH64
#define FIRST_FOREIGN_CALL 0x40000000
#else
#error "Add this processor here, or Kooshi would not be offline on it."
#endif

#define LOAD(field) BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, field))
#define SKIP_IF(value, count) BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, value, count, 0)
#define ANSWER(value) BPF_STMT(BPF_RET | BPF_K, value)
#define REFUSE(error) ANSWER(SECCOMP_RET_ERRNO | (error))

gboolean offline_enter(void) {
  struct sock_filter rules[] = {
      LOAD(arch),
      SKIP_IF(ARCHITECTURE, 1),
      REFUSE(EPERM),
      LOAD(nr),
      BPF_JUMP(BPF_JMP | BPF_JGE | BPF_K, FIRST_FOREIGN_CALL, 0, 1),
      REFUSE(ENOSYS),
      // This can open sockets as well, without calling socket().
      BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_io_uring_setup, 0, 1),
      REFUSE(ENOSYS),
      SKIP_IF(__NR_socket, 1),
      ANSWER(SECCOMP_RET_ALLOW),
      // Sockets inside this computer stay: the window, the sound and the file dialog need them.
      LOAD(args[0]),
      SKIP_IF(AF_UNIX, 2),
      SKIP_IF(AF_NETLINK, 1),
      REFUSE(EACCES),
      ANSWER(SECCOMP_RET_ALLOW),
  };
  struct sock_fprog program = {G_N_ELEMENTS(rules), rules};
  return prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) == 0 &&
         prctl(PR_SET_SECCOMP, SECCOMP_MODE_FILTER, &program) == 0;
}

static const char BLOCK_LIST[] =
    "[{\"trigger\":{\"url-filter\":\"^https?:\"},\"action\":{\"type\":\"block\"}},"
    "{\"trigger\":{\"url-filter\":\"^wss?:\"},\"action\":{\"type\":\"block\"}},"
    "{\"trigger\":{\"url-filter\":\"^ftp:\"},\"action\":{\"type\":\"block\"}}]";

static void on_download(WebKitWebContext *context, WebKitDownload *download, gpointer data) {
  webkit_download_cancel(download);
}

static WebKitWebView *make_view(WebKitUserContentFilter *block_list) {
  WebKitWebContext *context = webkit_web_context_new_ephemeral();
  webkit_web_context_set_cache_model(context, WEBKIT_CACHE_MODEL_DOCUMENT_VIEWER);
  g_signal_connect(context, "download-started", G_CALLBACK(on_download), NULL);

  // Should a request get past everything else, it goes to a proxy that does not exist.
  WebKitNetworkProxySettings *nowhere = webkit_network_proxy_settings_new("http://127.0.0.1:9", NULL);
  webkit_website_data_manager_set_network_proxy_settings(
      webkit_web_context_get_website_data_manager(context), WEBKIT_NETWORK_PROXY_MODE_CUSTOM, nowhere);
  webkit_network_proxy_settings_free(nowhere);

  WebKitUserContentManager *content = webkit_user_content_manager_new();
  webkit_user_content_manager_add_filter(content, block_list);
  WebKitSettings *settings = webkit_settings_new_with_settings(
      "enable-developer-extras", FALSE, "enable-back-forward-navigation-gestures", FALSE,
      "enable-html5-database", FALSE, "enable-html5-local-storage", FALSE, "enable-page-cache", FALSE,
      "javascript-can-open-windows-automatically", FALSE, NULL);
  WebKitWebView *view = g_object_new(WEBKIT_TYPE_WEB_VIEW, "web-context", context,
                                     "user-content-manager", content, "settings", settings, NULL);
  g_object_unref(settings);
  g_object_unref(content);
  g_object_unref(context);
  return view;
}

static void on_block_list(GObject *source, GAsyncResult *result, gpointer data) {
  g_autoptr(GTask) task = data;
  GError *error = NULL;
  WebKitUserContentFilter *block_list =
      webkit_user_content_filter_store_save_finish(WEBKIT_USER_CONTENT_FILTER_STORE(source), result, &error);
  if (!block_list) {
    g_task_return_error(task, error);
    return;
  }
  g_task_return_pointer(task, g_object_ref_sink(make_view(block_list)), g_object_unref);
  webkit_user_content_filter_unref(block_list);
}

void offline_view_new(const char *folder, GAsyncReadyCallback ready, gpointer data) {
  g_autofree char *path = g_build_filename(folder, "WebKit", NULL);
  g_autoptr(WebKitUserContentFilterStore) store = webkit_user_content_filter_store_new(path);
  g_autoptr(GBytes) json = g_bytes_new_static(BLOCK_LIST, sizeof BLOCK_LIST - 1);
  webkit_user_content_filter_store_save(store, "offline", json, NULL, on_block_list,
                                        g_task_new(NULL, NULL, ready, data));
}

WebKitWebView *offline_view_finish(GAsyncResult *result, GError **error) {
  return g_task_propagate_pointer(G_TASK(result), error);
}
