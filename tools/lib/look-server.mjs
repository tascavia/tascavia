// The app as it is, with one script more in its page, for the tools that look at it (tools/webkit-look.mjs, tools/iphone-look.mjs): what the
// script asks for (tools/lib/look.js) is done here.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT } from "./app-files.mjs";
import { serve } from "./browser.mjs";

/** The options of both: [script] --app <folder> --out <folder>, and what else each takes (option). */
export function options(script, out){
  const args = process.argv.slice(2), option = (name, or) => { const i = args.indexOf(name); return i < 0 ? or : args.splice(i, 2)[1]; };
  return {option, app: resolve(option("--app", ROOT)), out: resolve(option("--out", join(ROOT, out))), script: () => resolve(args[0] || join(ROOT, script))};
}

/** picture(file): the screen as it is, in that file; end(code): the script came to its end, 1 if it failed. */
export function lookServer({app, script, out, picture, end}){
  return serve({root: app, first: async (req, res) => {
    const path = new URL(req.url, "http://x").pathname, js = text => res.writeHead(200, {"content-type": "text/javascript"}).end(text);
    if(path === "/"){ res.writeHead(200, {"content-type": "text/html"}).end(readFileSync(join(app, "index.html"), "utf8").replace("</body>", '<script type="module" src="/look/start.js"></script></body>')); return true; }
    if(path === "/look/start.js"){ js('import { run } from "/look.js"; run("/look/script.js");'); return true; }
    if(path === "/look.js"){ js(readFileSync(join(ROOT, "tools/lib/look.js"))); return true; }
    if(path === "/look/script.js"){ js(readFileSync(script)); return true; }
    if(!path.startsWith("/look/")) return false;
    let said = "";
    for await(const chunk of req) said += chunk;
    if(path === "/look/say") console.log(said);
    if(path === "/look/shot"){ const file = join(out, (said.replace(/[^\w-]+/g, "-") || "shot") + ".png"); picture(file); console.log(file); }
    res.writeHead(200).end();
    if(path === "/look/end") setTimeout(() => end(+said), 100);
    return true;
  }});
}
