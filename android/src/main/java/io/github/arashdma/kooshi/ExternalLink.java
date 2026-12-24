package io.github.arashdma.kooshi;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import java.util.Set;

/**
 * The page links to a few fixed pages and one email address. They open in the user's browser or mail
 * app, never inside this one, and nothing is added to them, so no data can leave this way.
 */
final class ExternalLink {
    private static final Set<String> ALLOWED = Set.of(
        "mailto:arashdma@gmail.com?subject=Kooshi",
        "https://t.me/arashdma",
        "https://kooshi.pages.dev/#guide",
        "https://github.com/Arashdma/kooshi/releases/latest",
        "https://vibefarsi.ir/",
        "https://farsifyui.ir/",
        "https://www.linkedin.com/in/mohammad-sanavi-8a2083298/",
        "https://fonts.google.com/specimen/Estedad",
        "https://arashdma.github.io/Arashdma-Portfolio/");

    private ExternalLink() {}

    static void open(Activity activity, Uri address) {
        if (!ALLOWED.contains(address.toString())) return;
        boolean isMail = "mailto".equals(address.getScheme());
        try {
            activity.startActivity(new Intent(isMail ? Intent.ACTION_SENDTO : Intent.ACTION_VIEW, address));
        } catch (ActivityNotFoundException error) {
            // No browser or mail app: there is nothing to open it with.
        }
    }
}
