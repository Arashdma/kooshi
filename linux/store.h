#pragma once
#include <glib.h>

/** Makes the folder, for this user only, and keeps a copy of the data per day. */
gboolean store_prepare(const char *folder, GError **error);
/** The saved JSON, or NULL when there is none or it is damaged beyond parsing. */
char *store_load(const char *folder);
gboolean store_save(const char *folder, const char *json, GError **error);
/** Writes beside the old file and then swaps them, so a power cut cannot leave half a file. */
gboolean store_write(const char *path, const char *text, GError **error);
gboolean store_is_json_object(const char *text);
