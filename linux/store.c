#include "store.h"
#include <errno.h>
#include <gio/gio.h>
#include <glib/gstdio.h>
#include <jsc/jsc.h>
#include <string.h>

#define COPIES_TO_KEEP 7

static char *state_file(const char *folder) { return g_build_filename(folder, "state.json", NULL); }

gboolean store_is_json_object(const char *text) {
  g_autoptr(JSCContext) context = jsc_context_new();
  g_autoptr(JSCValue) value = jsc_value_new_from_json(context, text);
  return value && jsc_value_is_object(value) && !jsc_value_is_array(value);
}

gboolean store_write(const char *path, const char *text, GError **error) {
  return g_file_set_contents_full(path, text, -1,
                                  G_FILE_SET_CONTENTS_CONSISTENT | G_FILE_SET_CONTENTS_DURABLE, 0600, error);
}

static gint newest_first(gconstpointer a, gconstpointer b) {
  return strcmp(*(const char *const *)b, *(const char *const *)a);
}

static void delete_old_copies(const char *folder) {
  g_autoptr(GDir) files = g_dir_open(folder, 0, NULL);
  g_autoptr(GPtrArray) copies = g_ptr_array_new_with_free_func(g_free);
  const char *name;
  while (files && (name = g_dir_read_name(files)))
    if (g_str_has_prefix(name, "state-") && g_str_has_suffix(name, ".json"))
      g_ptr_array_add(copies, g_strdup(name));
  g_ptr_array_sort(copies, newest_first);
  for (guint i = COPIES_TO_KEEP; i < copies->len; i++) {
    g_autofree char *path = g_build_filename(folder, copies->pdata[i], NULL);
    g_unlink(path);
  }
}

gboolean store_prepare(const char *folder, GError **error) {
  if (g_mkdir_with_parents(folder, 0700) != 0) {
    g_set_error_literal(error, G_FILE_ERROR, g_file_error_from_errno(errno), g_strerror(errno));
    return FALSE;
  }
  g_autofree char *path = state_file(folder);
  g_autoptr(GDateTime) now = g_date_time_new_now_local();
  g_autofree char *copy = g_strdup_printf("%s/state-%04d-%02d-%02d.json", folder, g_date_time_get_year(now),
                                          g_date_time_get_month(now), g_date_time_get_day_of_month(now));
  if (g_file_test(path, G_FILE_TEST_EXISTS) && !g_file_test(copy, G_FILE_TEST_EXISTS)) {
    g_autoptr(GFile) from = g_file_new_for_path(path);
    g_autoptr(GFile) to = g_file_new_for_path(copy);
    if (!g_file_copy(from, to, G_FILE_COPY_NONE, NULL, NULL, NULL, error)) return FALSE;
  }
  delete_old_copies(folder);
  return TRUE;
}

char *store_load(const char *folder) {
  g_autofree char *path = state_file(folder);
  char *json = NULL;
  if (!g_file_get_contents(path, &json, NULL, NULL)) return NULL;
  if (g_utf8_validate(json, -1, NULL) && store_is_json_object(json)) return json;
  g_free(json);
  return NULL;
}

gboolean store_save(const char *folder, const char *json, GError **error) {
  g_autofree char *path = state_file(folder);
  return store_write(path, json, error);
}
