#!/usr/bin/env node
// Looks at the app as an iPhone draws it, without an iPhone: WebKit, Safari's engine, on a screen nobody sees, as wide and as dense as a phone's.
// To measure and to take pictures, by hand, when something is seen on an iPhone only: Chrome puts every box on whole pixels, Safari does not, so two
// bars that touch in one may have a hair between them in the other. What must always hold is a check in tools/webkit.mjs (`npm run webkit`).
//
//   npm run look                                       the example: a day and a window, in dist/look/
//   npm run look -- my-script.js                       a script of yours, run in the page (tools/lib/look-example.js to start from)
//   npm run look -- my-script.js --size 375x667@2      another phone (402x874@3 without)
//   npm run look -- my-script.js --out some/folder
//   npm run look -- my-script.js --app ../before       the app in another folder, to compare (git worktree add ../before v5.13.2)
//
// Linux, on Wayland or not. It needs sway (the hidden screen), grim (the pictures) and WebKitGTK with its MiniBrowser:
//   Arch: sway grim webkit2gtk-4.1     Debian, Ubuntu: sway grim webkit2gtk-driver
// The keyboard of a phone, the notch and Safari's own bars are not there: for those, npm run iphone, or a phone.

import { spawn, spawnSync, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lookServer, options } from "./lib/look-server.mjs";
import { miniBrowser } from "./lib/minibrowser.mjs";

const stop = why => { console.error("webkit-look: " + why); process.exit(1); };
if(process.platform === "darwin") stop("on a Mac, a simulated iPhone: npm run iphone; or Safari itself: npm run webkit");
if(process.platform !== "linux") stop("only on Linux");
for(const name of ["sway", "grim"]) if(spawnSync(name, ["-h"], {stdio: "ignore"}).error) stop(`${name} not found: install it (it is a package of that name)`);
let browserPath = "";
try{ browserPath = miniBrowser(); }catch(e){ stop(e.message); }

const given = options("tools/lib/look-example.js", "dist/look"), {app, out} = given, size = given.option("--size", "402x874@3"), script = given.script();
const [, w, h, dense] = /^(\d+)x(\d+)@([\d.]+)$/.exec(size) || stop(`a size is like 402x874@3, not ${size}`);
if(!existsSync(script)) stop(`no script ${script}`);
mkdirSync(out, {recursive: true});

// The hidden screen: a sway of its own, apart from the session in use, whatever that is.
const wait = ms => new Promise(r => setTimeout(r, ms)), work = mkdtempSync(join(tmpdir(), "webkit-look-"));
const run = process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid()}`, screens = () => existsSync(run) ? readdirSync(run).filter(f => /^wayland-\d+$/.test(f)) : [];
const env = {...process.env, XDG_RUNTIME_DIR: run, WLR_BACKENDS: "headless", WLR_LIBINPUT_NO_DEVICES: "1", WLR_RENDERER: "pixman"};
for(const name of ["WAYLAND_DISPLAY", "DISPLAY", "SWAYSOCK", "HYPRLAND_INSTANCE_SIGNATURE"]) delete env[name];
writeFileSync(join(work, "config"), `output HEADLESS-1 resolution ${Math.round(w * dense)}x${Math.round(h * dense)} position 0 0 scale ${dense}\ndefault_border none\ndefault_floating_border none\nxwayland disable\n`);
const before = screens(), sway = spawn("sway", ["-c", join(work, "config")], {env, stdio: "ignore"});
let browser = null, screen = "";
const end = code => { browser?.kill(); sway.kill(); rmSync(work, {recursive: true, force: true}); process.exit(code); };
process.on("SIGINT", () => end(1));
for(let i = 0; i < 50 && !screen; i++){ await wait(100); screen = screens().find(s => !before.includes(s)) || ""; }
if(!screen){ console.error("webkit-look: sway did not start its hidden screen"); end(1); }
env.WAYLAND_DISPLAY = screen;

const server = await lookServer({app, script, out, end, picture: file => execFileSync("grim", [file], {env})});
browser = spawn(browserPath, ["--full-screen", "--private", `http://127.0.0.1:${server.address().port}/`], {stdio: "ignore", env: {...env, GDK_BACKEND: "wayland", WEBKIT_DISABLE_DMABUF_RENDERER: "1", LIBGL_ALWAYS_SOFTWARE: "1"}});
browser.on("error", e => { console.error("webkit-look: " + e.message); end(1); });
setTimeout(() => { console.error("webkit-look: over two minutes, stopped"); end(1); }, 120000);
