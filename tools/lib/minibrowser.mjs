// WebKitGTK's own small browser, Safari's engine on Linux: where each distribution puts it.
import { existsSync } from "node:fs";

const DIRS = ["/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1", "/usr/lib/aarch64-linux-gnu/webkit2gtk-4.1", "/usr/lib/x86_64-linux-gnu/webkitgtk-6.0", "/usr/lib/webkitgtk-6.0",
  "/usr/lib/webkit2gtk-4.1", "/usr/libexec/webkit2gtk-4.1", "/usr/libexec/webkitgtk-6.0"];

export function miniBrowser(){
  const found = [process.env.WEBKIT_BROWSER, ...DIRS.map(d => d + "/MiniBrowser")].find(p => p && existsSync(p));
  if(!found) throw new Error("WebKitGTK's MiniBrowser not found: install WebKitGTK, or set WEBKIT_BROWSER");
  return found;
}
