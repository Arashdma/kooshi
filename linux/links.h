#pragma once
#include <glib.h>

/** Call this before the app goes offline: the browser must not inherit that. */
void links_prepare(void);
/** Opens one of the few fixed pages in the user's browser or mail app. Any other address is ignored. */
void links_open(const char *address);
