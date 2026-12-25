#include "links.h"
#include <fcntl.h>
#include <signal.h>
#include <unistd.h>

/**
 * The page links to a few fixed pages and one email address. They open in the user's browser or mail
 * app, never inside this one, and nothing is added to them, so no data can leave this way.
 */
static const char *const ALLOWED[] = {
    "mailto:arashdma@gmail.com?subject=Kooshi",
    "https://t.me/arashdma",
    "https://kooshi.pages.dev/#guide",
    "https://github.com/Arashdma/kooshi/releases/latest",
    "https://vibefarsi.ir/",
    "https://farsifyui.ir/",
    "https://www.linkedin.com/in/mohammad-sanavi-8a2083298/",
    "https://fonts.google.com/specimen/Estedad",
    "https://arashdma.github.io/Arashdma-Portfolio/",
};

static int opener = -1;

/**
 * A browser started by an offline app would be offline too. So a small copy of this process stays
 * behind that is not. All it can be told is the number of a link in the list above.
 */
void links_prepare(void) {
  int ends[2];
  if (pipe2(ends, O_CLOEXEC) != 0) return;
  pid_t child = fork();
  if (child == 0) {
    close(ends[1]);
    setsid();
    signal(SIGCHLD, SIG_IGN);
    guint8 number;
    while (read(ends[0], &number, 1) == 1)
      if (number < G_N_ELEMENTS(ALLOWED) && fork() == 0) {
        execlp("xdg-open", "xdg-open", ALLOWED[number], NULL);
        _exit(1);
      }
    _exit(0);
  }
  close(ends[0]);
  if (child > 0) opener = ends[1];
  else close(ends[1]);
}

void links_open(const char *address) {
  for (guint8 number = 0; number < G_N_ELEMENTS(ALLOWED); number++)
    if (g_strcmp0(address, ALLOWED[number]) == 0 && write(opener, &number, 1) != 1)
      g_warning("Could not open %s", address);
}
