#!/usr/bin/env node
// Looks at the app on a simulated iPhone, on the whole screen as from its Home Screen, with its keyboard: what neither Chrome nor WebKit on Linux
// shows. To measure and to take pictures, by hand, after a change to the windows, to what is written in them, to what sticks to the screen.
//
//   npm run iphone                                     a description written with the keyboard open, in dist/iphone/
//   npm run iphone -- tools/iphone/fingers.js          what fingers do: two taps, two fingers, one
//   npm run iphone -- my-script.js                     a script of yours, run in the page (tools/iphone/keyboard.js to start from)
//   npm run iphone -- my-script.js --out some/folder
//   npm run iphone -- my-script.js --app ../before     the app in another folder, to compare (git worktree add ../before v5.13.2)
//   npm run iphone -- --phone "iPhone 17 Pro"          a phone among those of Xcode (the latest without)
//
// On a Mac with Xcode, one minute or two (on GitHub's, slower, up to five). Without a Mac: on GitHub, Actions, "iPhone", Run workflow (.github/workflows/iphone.yml); a fork has it too.
// Safari's own bars are not there. A tap is the script's click(), or its fingers() when the phone's own touches matter: to scroll, hold, select, zoom.

import { spawn, execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { cpus, loadavg } from "node:os";
import { join } from "node:path";
import { ROOT } from "./lib/app-files.mjs";
import { lookServer, options } from "./lib/look-server.mjs";

const stop = why => { console.error("iphone-look: " + why); process.exit(1); };
if(process.platform !== "darwin") stop("only on a Mac with Xcode. On Linux: npm run look, without the keyboard; or on GitHub, Actions, \"iPhone\", Run workflow");
const given = options("tools/iphone/keyboard.js", "dist/iphone"), {app, out} = given, wanted = given.option("--phone", ""), script = given.script();
if(!existsSync(script)) stop(`no script ${script}`);
const sh = (...a) => { try{ return execFileSync(a[0], a.slice(1), {encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]}); }catch(e){ return stop(`${a.slice(0, 4).join(" ")}: ${String(e.stderr || e.message).trim()}`); } };

// The latest iPhone of the latest iOS, but for the big ones, or the one asked for.
const phones = Object.entries(JSON.parse(sh("xcrun", "simctl", "list", "devices", "available", "-j")).devices).filter(([os]) => /iOS/.test(os))
  .flatMap(([os, list]) => list.map(d => ({...d, os: os.split("iOS-")[1].replace("-", ".")}))).filter(d => wanted ? d.name === wanted : /^iPhone \d+( Pro)?$/.test(d.name))
  .sort((a, b) => b.os.localeCompare(a.os, "en", {numeric: true}) || b.name.localeCompare(a.name, "en", {numeric: true}));
const phone = phones[0] || stop(wanted ? `no ${wanted} in Xcode: xcrun simctl list devices` : "no iPhone in Xcode");
console.log(`${phone.name}, iOS ${phone.os}`);

const bundle = join(ROOT, "dist/iphone-look.app"), name = "org.example.look";
mkdirSync(bundle, {recursive: true}); mkdirSync(out, {recursive: true});
cpSync(join(ROOT, "tools/iphone/Info.plist"), join(bundle, "Info.plist"));
const target = `${process.arch === "arm64" ? "arm64" : "x86_64"}-apple-ios17.0-simulator`, source = f => join(ROOT, "tools/iphone", f), finger = join(ROOT, "dist/finger.o");
sh("xcrun", "-sdk", "iphonesimulator", "clang", "-target", target, "-fobjc-arc", "-c", source("finger.m"), "-o", finger);
sh("xcrun", "-sdk", "iphonesimulator", "swiftc", "-swift-version", "5", "-target", target, "-import-objc-header", source("finger.h"), source("main.swift"), finger, "-o", join(bundle, "Page"));
// The keyboard is on the screen only when the Mac's own is not lent to the phone.
sh("defaults", "write", "com.apple.iphonesimulator", "ConnectHardwareKeyboard", "-bool", "false");
sh("xcrun", "simctl", "bootstatus", phone.udid, "-b");
sh("open", "-a", "Simulator");
sh("xcrun", "simctl", "ui", phone.udid, "appearance", "dark");
// A phone just made covers its first keyboard with a welcome: said already.
for(const seen of ["DidShowContinuousPathIntroduction", "DidShowGestureKeyboardIntroduction"]) sh("xcrun", "simctl", "spawn", phone.udid, "defaults", "write", "com.apple.keyboard.preferences", seen, "-bool", "true");
sh("xcrun", "simctl", "install", phone.udid, bundle);

// A phone just started keeps the Mac at work for minutes: with 250 things waiting for 4 processors a tap came after 19 seconds, whatever the app. Some calm first.
const load = () => loadavg()[0] / cpus().length;
for(let k = 0; k < 36 && load() > 3; k++){ if(!k) console.log(`the Mac is busy, ${Math.round(load())} things a processor: waiting for it`); await new Promise(r => setTimeout(r, 10000)); }
if(load() > 3) console.log(`still ${Math.round(load())}: what is late may be its doing`);

let page = null;
const end = code => { page?.kill(); try{ execFileSync("xcrun", ["simctl", "terminate", phone.udid, name], {stdio: "ignore"}); }catch(e){ /* closed already */ } process.exit(code); };
process.on("SIGINT", () => end(1));
const server = await lookServer({app, script, out, end, picture: file => sh("xcrun", "simctl", "io", phone.udid, "screenshot", file)});
page = spawn("xcrun", ["simctl", "launch", "--console-pty", "--terminate-running-process", phone.udid, name], {env: {...process.env, SIMCTL_CHILD_PAGE: `http://127.0.0.1:${server.address().port}/`}, stdio: ["ignore", "inherit", "inherit"]});
page.on("exit", code => { if(code) end(1); });
setTimeout(() => { console.error("iphone-look: over eight minutes, stopped"); end(1); }, 480000);
