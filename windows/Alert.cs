using System.Windows.Forms;

namespace Kooshi;

/// <summary>Message boxes, right to left.</summary>
internal static class Alert
{
    /// <summary>Also how a second copy finds a message that is still open.</summary>
    public const string Caption = "کوشی";
    private const MessageBoxOptions Persian = MessageBoxOptions.RtlReading | MessageBoxOptions.RightAlign;

    public static void Show(string title, string detail) =>
        MessageBox.Show(
            $"{title}\n\n{detail}", Caption, MessageBoxButtons.OK, MessageBoxIcon.Warning,
            MessageBoxDefaultButton.Button1, Persian);

    public static bool Ask(string question) =>
        MessageBox.Show(
            question, Caption, MessageBoxButtons.OKCancel, MessageBoxIcon.Question,
            MessageBoxDefaultButton.Button1, Persian) == DialogResult.OK;
}
