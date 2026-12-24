using System.Collections.Generic;
using System.Diagnostics;

namespace Kooshi;

/// <summary>
/// The page links to a few fixed pages and one email address. They open in the user's browser or mail
/// app, never inside this one, and nothing is added to them, so no data can leave this way.
/// </summary>
internal static class ExternalLink
{
    private static readonly HashSet<string> Allowed =
    [
        "mailto:arashdma@gmail.com?subject=Kooshi",
        "https://t.me/arashdma",
        "https://kooshi.pages.dev/#guide",
        "https://github.com/Arashdma/kooshi/releases/latest",
        "https://vibefarsi.ir/",
        "https://farsifyui.ir/",
        "https://www.linkedin.com/in/mohammad-sanavi-8a2083298/",
        "https://fonts.google.com/specimen/Estedad",
        "https://arashdma.github.io/Arashdma-Portfolio/",
    ];

    public static void Open(string address)
    {
        if (!Allowed.Contains(address)) return;
        try
        {
            Process.Start(address);
        }
        catch (System.ComponentModel.Win32Exception)
        {
            Alert.Show("این پیوند باز نشد.", address);
        }
    }
}
