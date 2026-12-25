#pragma once
#include <webkit2/webkit2.h>

/** Runs the scripts that a test writes to stdin in the page, one JSON string a line, and prints the answers. */
void test_listen(WebKitWebView *view);
