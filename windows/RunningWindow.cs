using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace Kooshi;

/// <summary>Brings the window that is already open to the front and gives it a file to open.</summary>
internal static class RunningWindow
{
    /// <summary>What Windows calls the window of a message box.</summary>
    private const string MessageClass = "#32770";
    private const int CopyData = 0x004A;
    private const int Restore = 9;
    private const uint AbortIfHung = 0x0002;
    /// <summary>Tells our messages from those of other programs.</summary>
    private static readonly IntPtr Tag = new(0x4B4F4F53);

    [StructLayout(LayoutKind.Sequential)]
    private struct CopiedData
    {
        public IntPtr Tag;
        public int Size;
        public IntPtr Text;
    }

    public static void Show(string file)
    {
        var window = Find();
        // The first copy may still be starting.
        for (var i = 0; i < 50 && window == IntPtr.Zero && FindWindow(MessageClass, Alert.Caption) == IntPtr.Zero; i++)
        {
            Thread.Sleep(100);
            window = Find();
        }
        if (window == IntPtr.Zero)
        {
            // It is asking or reporting something, perhaps behind another window.
            var message = FindWindow(MessageClass, Alert.Caption);
            if (message != IntPtr.Zero) SetForegroundWindow(message);
            else Alert.Show("کوشی بازه، ولی پنجره‌اش پیدا نیست.", "کامپیوتر رو یه بار خاموش و روشن کن.");
            return;
        }
        if (IsIconic(window)) ShowWindow(window, Restore);
        SetForegroundWindow(window);

        var text = Marshal.StringToHGlobalUni(file);
        try
        {
            var data = new CopiedData { Tag = Tag, Size = file.Length * 2, Text = text };
            SendMessageTimeout(window, CopyData, IntPtr.Zero, ref data, AbortIfHung, 5000, out _);
        }
        finally
        {
            Marshal.FreeHGlobal(text);
        }
    }

    private static IntPtr Find() => FindWindow(null, MainWindow.Title);

    /// <summary>The file in a message from <see cref="Show"/>, or null for any other message.</summary>
    public static string? ReadFile(Message message)
    {
        if (message.Msg != CopyData) return null;
        var data = Marshal.PtrToStructure<CopiedData>(message.LParam);
        return data.Tag == Tag ? Marshal.PtrToStringUni(data.Text, data.Size / 2) : null;
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindow(string? className, string title);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr window, int command);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessageTimeout(
        IntPtr window, int message, IntPtr sender, ref CopiedData data, uint flags, uint timeout,
        out IntPtr result);
}
