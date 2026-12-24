using System.Windows.Forms;

namespace Kooshi;

/// <summary>Message boxes, right to left.</summary>
internal static class Alert
{
    private const MessageBoxOptions Persian = MessageBoxOptions.RtlReading | MessageBoxOptions.RightAlign;

    public static void Show(string title, string detail) =>
        MessageBox.Show(
            $"{title}\n\n{detail}", "کوشی", MessageBoxButtons.OK, MessageBoxIcon.Warning,
            MessageBoxDefaultButton.Button1, Persian);

    public static bool Ask(string question) =>
        MessageBox.Show(
            question, "کوشی", MessageBoxButtons.OKCancel, MessageBoxIcon.Question,
            MessageBoxDefaultButton.Button1, Persian) == DialogResult.OK;
}
