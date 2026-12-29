// Starts the office on Windows without a black window. Everything else is in office.mjs.
using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
static class Start {
  [STAThread]
  static void Main() {
    string here = AppDomain.CurrentDomain.BaseDirectory;
    try {
      var p = new ProcessStartInfo(Path.Combine(here, "node.exe"), "\"" + Path.Combine(here, "app", "bin", "office.mjs") + "\" app");
      p.UseShellExecute = false;
      p.CreateNoWindow = true;
      p.WorkingDirectory = here;
      Process.Start(p);
    } catch (Exception e) {
      MessageBox.Show("The office could not start. Installing it again may help.\n\n" + e.Message, "Agent Office");
    }
  }
}
