#include "test.h"
#include <gio/gunixinputstream.h>
#include <unistd.h>

static void read_next(GDataInputStream *input, WebKitWebView *view);

static void on_answer(GObject *view, GAsyncResult *result, gpointer input) {
  g_autoptr(GError) error = NULL;
  g_autoptr(JSCValue) value =
      webkit_web_view_call_async_javascript_function_finish(WEBKIT_WEB_VIEW(view), result, &error);
  g_autofree char *json = value ? jsc_value_to_json(value, 0) : NULL;
  if (error) {
    g_autofree char *message = g_strescape(error->message, NULL);
    g_print("kooshi-error \"%s\"\n", message);
  } else g_print("kooshi-answer %s\n", json ? json : "null");
  read_next(input, WEBKIT_WEB_VIEW(view));
}

static void on_line(GObject *input, GAsyncResult *result, gpointer view) {
  g_autofree char *line =
      g_data_input_stream_read_line_finish(G_DATA_INPUT_STREAM(input), result, NULL, NULL);
  if (!line) return;
  g_autoptr(JSCContext) context = jsc_context_new();
  g_autoptr(JSCValue) script = jsc_value_new_from_json(context, line);
  g_autofree char *body = jsc_value_to_string(script);
  webkit_web_view_call_async_javascript_function(view, body, -1, NULL, NULL, NULL, NULL, on_answer, input);
}

static void read_next(GDataInputStream *input, WebKitWebView *view) {
  g_data_input_stream_read_line_async(input, G_PRIORITY_DEFAULT, NULL, on_line, view);
}

void test_listen(WebKitWebView *view) {
  g_autoptr(GInputStream) keyboard = g_unix_input_stream_new(STDIN_FILENO, FALSE);
  read_next(g_data_input_stream_new(keyboard), view);
}
