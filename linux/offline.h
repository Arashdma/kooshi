#pragma once
#include <webkit2/webkit2.h>

/** Asks the kernel to refuse every internet socket of this process and all it starts, for good. */
gboolean offline_enter(void);

/** A web view that refuses anything but local content. NULL and an error when it cannot be locked down. */
void offline_view_new(const char *folder, GAsyncReadyCallback ready, gpointer data);
WebKitWebView *offline_view_finish(GAsyncResult *result, GError **error);
