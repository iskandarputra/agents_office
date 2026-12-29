// Starts the office on Windows without a black window. Everything else is in office.mjs.
// With --tray it is the icon near the clock instead, started by server/tray.mjs. In: lines "number <tab> text <tab> name of Quit".
// Out: "ready", "open", "quit". It ends when nobody talks to it.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
static class Start {
  [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr h);
  [STAThread]
  static void Main(string[] a) {
    if (a.Length == 1 && a[0] == "--tray") { Tray(); return; }
    string here = AppDomain.CurrentDomain.BaseDirectory;
    try {
      var p = new ProcessStartInfo(Path.Combine(here, "node.exe"), "\"" + Path.Combine(here, "app", "bin", "office.mjs") + "\" app" + (a.Length == 1 && a[0] == "--background" ? " --background" : ""));
      p.UseShellExecute = false;
      p.CreateNoWindow = true;
      p.WorkingDirectory = here;
      Process.Start(p);
    } catch (Exception e) {
      MessageBox.Show("The office could not start. Installing it again may help.\n\n" + e.Message, "Agent Office");
    }
  }
  static void Say(string s) {
    var o = Console.OpenStandardOutput();
    var b = Encoding.UTF8.GetBytes(s + "\n");
    try { o.Write(b, 0, b.Length); o.Flush(); } catch (IOException) { }
  }
  static void Tray() {
    Application.EnableVisualStyles();
    var own = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
    var need = WithDot(own);
    var menu = new ContextMenuStrip();
    var state = new ToolStripMenuItem("Agent Office") { Enabled = false };
    var open = new ToolStripMenuItem("Open the office");
    var quit = new ToolStripMenuItem("Quit");
    open.Click += delegate { Say("open"); };
    quit.Click += delegate { Say("quit"); };
    menu.Items.AddRange(new ToolStripItem[] { state, new ToolStripSeparator(), open, quit });
    var icon = new NotifyIcon { Icon = own, Text = "Agent Office", ContextMenuStrip = menu, Visible = true };
    icon.MouseClick += delegate(object s, MouseEventArgs e) { if (e.Button == MouseButtons.Left) Say("open"); };
    var ui = menu.Handle; // makes the menu's window, which brings the lines to this thread
    var t = new Thread(delegate() {
      var r = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8);
      string l;
      while ((l = r.ReadLine()) != null) {
        var x = l.Split('\t');
        if (x.Length != 3) continue;
        menu.BeginInvoke((MethodInvoker)delegate {
          icon.Icon = x[0] == "0" ? own : need;
          var tip = "Agent Office: " + x[1];
          icon.Text = tip.Length > 63 ? tip.Substring(0, 63) : tip;
          state.Text = x[1];
          quit.Text = x[2];
        });
      }
      menu.BeginInvoke((MethodInvoker)delegate { icon.Visible = false; Application.Exit(); });
    });
    t.IsBackground = true;
    t.Start();
    Say("ready");
    Application.Run();
    GC.KeepAlive(ui);
  }
  static Icon WithDot(Icon from) {
    using (var b = from.ToBitmap())
    using (var g = Graphics.FromImage(b))
    using (var dark = new SolidBrush(Color.FromArgb(24, 28, 30)))
    using (var orange = new SolidBrush(Color.FromArgb(255, 160, 40))) {
      float n = b.Width;
      g.SmoothingMode = SmoothingMode.AntiAlias;
      g.FillEllipse(dark, n * .46f, 0, n * .54f, n * .54f);
      g.FillEllipse(orange, n * .53f, n * .07f, n * .40f, n * .40f);
      IntPtr h = b.GetHicon();
      try { return (Icon)Icon.FromHandle(h).Clone(); } finally { DestroyIcon(h); }
    }
  }
}
