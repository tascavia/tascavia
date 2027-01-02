# Contributing

Thank you for wanting to improve Tascavia. This page explains how the
project is put together and what a change needs before it can be merged.

## What the project promises

Three promises shape every decision. A change that breaks one of them will not be
merged, however useful it is otherwise.

1. **The trip never leaves the device**, except where [docs/privacy.md](docs/privacy.md)
   says, and that page lists all of it: a stop's name and address to find its
   position, a Maps short link to the resolver, the month of an exchange rate; with an
   account the traveller made, their trips on its service, the chats they linked, the
   pages they publish. No analytics, no request that carries trip data otherwise. A
   change to what leaves the phone, or to whom, goes in that page in the same change.
2. **It works offline.** Everything except the interactive map must work in airplane
   mode, on iPhone and Android, after the app has been opened once.
3. **Anyone can host it.** The app is static files. No build step is needed to run it
   locally, no server-side code, no dependency to install. The link resolver is a
   separate, optional service: a copy without one works, minus the reading of short
   links.

## Run it

```bash
git clone https://github.com/tascavia/tascavia.git
cd Tascavia
python3 -m http.server 4173
```

Open `http://localhost:4173/` and tap "See an example". Any static server works.

There is nothing to install. Node 22 or later is needed only for the checks:

```bash
npm run check   # example trip, offline file list, no private data in the repository
npm test        # unit tests
npm run e2e     # the app in headless Chrome, with the example trip
```

All three run on every pull request. `npm run e2e` needs Chrome or Chromium; set
`CHROME=/path/to/chrome` if it is not found. When you change what a traveller sees or
taps, add a check to `tools/e2e.mjs`.

**Without an iPhone.** Safari draws what Chrome hides: it does not put boxes on whole pixels, so two bars that touch
in Chrome may have a hair between them on an iPhone, with the page going by. `npm run webkit` checks the layout in
Safari's engine (Safari on a Mac, WebKitGTK on Linux) and runs on every pull request. On Linux, `npm run look` lets you
see it: the app in WebKit on a hidden screen, as wide and as dense as a phone's, with pictures in `dist/look/` and the
measures you ask for. Give it a script of yours, starting from `tools/lib/look-example.js`. What it needs is said at the
top of `tools/webkit-look.mjs`.

An iPhone's keyboard lifts the page, and what is fixed to the screen with it. `npm run iphone` shows it: a simulated
iPhone with its keyboard, on a Mac with Xcode, or on GitHub without one (Actions, "iPhone", Run workflow, on your
branch; the pictures are at the end of the run). It takes the same scripts, with `focus("#field")` for the keyboard to
come and `type("…")` to write. Without a script, a description is written in a new stop: it fails if its last line ends
under the buttons. Run it after a change to the windows or to what sticks to the screen. A real phone has the last word
all the same.

## How it is organised

The modules are in five layers, each a folder of `js/`: `context/` (versions, sharing, the
foundations), `program/` (days, plans, choices, marks), `trip/` (the trip and its places),
`ui/` (the UI framework: drawing, motion, the small menu, sheets,
questions, messages) and `screens/`. A module uses its own layer and those under it; the
first three never touch the page. The context knows no format: a kind of document gives it
its table of fields, its ids and its operations, as the trip does (and as an invented
packing list does in `test/context.test.mjs`). `node tools/check-layers.mjs` (in `npm run check`)
holds it. The components are seen and measured in `tools/gallery/`.

| Path | What it does |
|---|---|
| `index.html`, `css/app.css` | The page and its styles. |
| `design/` | The design system: `tokens.json` (colours, type, space, shapes, motion) and the rules every screen follows (`README.md`). `css/tokens.css` and the fonts in `css/fonts/` (Inter, SIL Open Font License) go with it. |
| `js/screens/app.js` | The start: drawing the page for the route, moving between pages, the service worker. |
| `js/screens/shell.js` | What every screen shares: the app's state, the page's elements, the route, `render` (the router's hook). Depends on no screen. |
| `js/screens/day.js`, `day-taps.js`, `day-actions.js` | The day: its stops and groups; what a tap does there; choosing, the small menus, About. |
| `js/screens/carry.js` | A stop, or a group of alternatives, carried with a finger to another place of its day. |
| `js/screens/drawer.js`, `sketch.js`, `mapsketch.js`, `ground.js` | The day's map: its drawer; the offline map, what it draws, what lies under its pins. |
| `js/screens/trips.js`, `info.js`, `me.js`, `strip.js` | Trips, Info, You and Welcome, the bar at the top. |
| `js/screens/session.js`, `sync.js`, `files.js`, `arrive.js` | The open trip and its changes; syncing with the account; the trip as a file; what comes from outside (a published page, a shared trip, a chat's request, a place shared by another app). |
| `js/screens/costs.js`, `assistant.js`, `acts.js`, `actions.js` | What the trip costs; your AI; the `[data-act]` buttons; what menus and About say. |
| `js/trip/trip.js` | The trip file format: `FIELDS`, one table for every field, from which come the checks and the JSON Schema; the conversion of format 1; what the app works out (trip id, cities). No DOM. |
| `js/trip/geo.js` | Groups stops into map zones, draws the offline sketch, and gives pins and lines their colours (kind of place, part of the day). No DOM. |
| `js/trip/areas.js` | Where each stop of a day is, among the cities the trip names, learned from the trip's own positions and addresses. No DOM. |
| `js/trip/journeys.js` | From a stop to the next in time: what is impossible, and so a mistake, and what there is little time for. No DOM. |
| `js/trip/stretches.js` | The line of a day and of the trip: the cities it goes through, the nights, the light. No DOM. |
| `js/context/sun.js` | Sunrise and sunset from the date and the place (the sunrise equation), and the part of the day of each stop. Nothing about it goes in the trip file. No DOM. |
| `js/context/money.js` | Amounts as people type them, in their currency, and what they make in another at the rate of their own day. No DOM, no network. |
| `js/context/rates.js` | The exchange rates of a month, from Frankfurter, kept on the phone. No DOM. |
| `js/trip/places/places.js` | What the app works out about a place: its part of the world, closing days, the language of its local name. No DOM. |
| `js/trip/links/links.js`, `sites.js` | The web page of a stop: which pages the screens show for it, what each is called; the sites the app knows, one entry each. A new site is an entry in `sites.js`. No DOM, no network. |
| `js/trip/private.js` | Private expenses: in the file and on the phone, never in a version or a merge. No DOM. |
| `js/trip/words.js` | The travellers' words: clean as they enter a trip (`written`), and as an assistant reads them (`readable`: whatever leaves for one goes through it). No DOM. |
| `js/trip/publish.js` | What of a trip may be published, and what was found in it for the traveller to review: one function, `publishable`, for every way a trip leaves for a page. No DOM. |
| `js/screens/livemap.js` | The interactive map: Google Maps, or MapLibre with OpenStreetMap from OpenFreeMap. |
| `js/screens/place-results.js` | Places offered to be taken: what a search found, or where a link leads; and the small map of a place. |
| `js/screens/updates.js` | A new version of the app: downloaded, offered when nothing is open, taken from You. |
| `js/screens/google.js` | Loads Google's script once per page, shared by the map and the address search. |
| `js/screens/editor.js` | The form to add or change a stop. |
| `js/ui/ask.js` | A question with buttons in a dialog: confirmations and choices. Use it instead of `confirm()`. |
| `js/ui/lift.js` | A thing of a list held until it comes off and carried up and down: the gesture, and what an iPhone asks of it. |
| `js/ui/clock.js` | A time of the day, asked in a dialog: two wheels and the day as a line. Use it instead of `<input type="time">`. |
| `js/trip/edit.js` | Adds, changes, moves and removes stops, in time order. No DOM. |
| `js/trip/changes.js` | Changes written by an AI assistant: an outline of the trip to send, the changes format it answers with (`travel-in-my-pocket/changes`), and applying it as one version. No DOM. |
| `js/trip/places/gmaps.js` | Reads Google Maps links and shared text: name, address, position. No DOM. |
| `js/trip/places/geocode.js` | Finds where an address or a name is: Google with a key, then the open services, the best for the place first. |
| `js/trip/places/around.js` | The address of the point the traveller is at, and the likeliest places around it. |
| `js/trip/places/ask.js` | One request to an open service: spaced, kept, tried again, a failing one left alone. |
| `js/trip/places/address.js` | An address read into its parts, and written from them; whether a place found is that address. |
| `js/trip/places/countries.js` | What changes from country to country in an address: the postal code, where the town is said, the words for an airport (docs/address-services.md: how to add one). |
| `js/trip/places/services/` | The services that know addresses, one file each, by country or region (docs/address-services.md: how to add one). |
| `js/context/version.js` | Version ids, like Git's, and how two versions relate. No DOM. |
| `js/context/schema.js` | A document's fields in one table: from it its checks, its JSON Schema and how two versions of it join. |
| `js/context/merge.js`, `diff.js`, `story.js` | Two versions joined three ways; what changed between them, item by item; when a part came and last changed. |
| `js/context/documents.js`, `changes.js`, `personal.js`, `sync.js` | The life of a document (an edit, a copy received, a version brought back); an assistant's list of changes, run through its operations; what is only one person's over it; agreeing with the service. |
| `js/program/days.js`, `join.js`, `marks.js` | The lists of stops of the days and where a stop goes by time; joining what spans the days (a stop moved, plans); my marks and the group's. |
| `js/trip/merge.js` | The three-way join of two versions of a trip: the two above, on the trip's fields. No DOM. |
| `js/trip/ids.js` | Stop ids: new ones, the fixed rule that converts the ids of before, copies told apart. No DOM. |
| `js/trip/diff.js` | What changed between two versions, stop by stop: the only comparison, used by the history and by the choice when a file is loaded. No DOM. |
| `js/screens/history.js` | The History sheet: the versions in words, and a way back to any of them. |
| `js/trip/trips.js` | What happens on an edit or a file received: `inspect` says how a file relates to the trip on the phone, `apply` carries out the traveller's choice. Versions, merges, restores, saved marks. No DOM. |
| `js/context/objects.js` | Keeps versions the way Git does: snapshots made of shared pieces, each stored once under its SHA-256. No DOM. |
| `js/context/share-api.js` | The contract with the sharing service: every route, what it takes and what it answers, the checks of both, and an OpenAPI page made from it. No DOM. |
| `js/context/share.js` | The app's side of the sharing service: the account kept on the phone, passkeys (WebAuthn), every call checked against the contract, the answer to a chat app that asks for the trips. |
| `js/trip/sync.js` | Trips on the phone and on the account until they agree, with the same rules as two files: taken, joined, sent. No DOM. |
| `js/screens/publishing.js` | The sheet to publish a trip "with the link", with what was found in it to review first. |
| `js/screens/account.js`, `js/screens/sharing.js` | The account's sheets (make one, passkeys and devices, recovery codes, linked chats, export, delete) and the sheet to share a trip (who sees it, invites). |
| `contract/` | `v1.lock.json`: the contract as released. Inside a version it only grows. |
| `js/context/store.js` | Storage on the device: IndexedDB, or the same calls in memory when the browser refuses storage. The tests use the memory one. |
| `js/context/i18n.js` | Interface texts. |
| `js/context/util.js` | Escaping, links, dates. No DOM. |
| `js/screens/icons.js` | Icons for the kinds of places (`TYPES`) and the ways of travelling (`TRAVEL`). No DOM. |
| `js/ui/theme.js` | Applies the chosen theme before the page is drawn. Plain script. |
| `icons/` | `icon.svg` and `icon-maskable.svg` are the sources; the PNGs are made from them with `rsvg-convert` (192, 512, the maskable 512, and 180 for the iPhone, on a square without rounded corners). |
| `sw.js` | Service worker: keeps the app available offline. |
| `worker/` | The link resolver, a separate and optional service on Cloudflare Workers: a Google Maps link in, name, address, position and kind of place out. It keeps nothing. How to put it online: `worker/README.md`. |
| `tools/` | Command-line checks, the build used for publishing, the browser check and the screenshots; `tools/lib/llms.mjs` builds `llms.txt`. `tools/lib/any-trip.mjs` invents trips for the browser check to draw: a new field of the format gets its values there. |
| `test/` | Unit tests and the joins' property tests (`node:test`, no dependencies). |
| `vendor/` | Third-party code, unmodified (MapLibre, with its licence). |
| `docs/trip-format.md` | The trip file format, for people who write trips. |
| `docs/creating-a-trip.md` | How to write a good trip file, for people and AI assistants. |
| `docs/using-the-app.md`, `docs/your-ai.md`, `docs/your-own-copy.md`, `docs/privacy.md`, `docs/google-maps.md` | The details the README leaves out: using the app, linking an AI, publishing a copy, everything that leaves the phone, a Google Maps key. |
| `AGENTS.md` | Instructions for AI coding agents. `CLAUDE.md` only points to it. |
| `.claude/skills/create-trip-file/` | A short skill that sends the agent to the two documents above. |

The code is plain JavaScript modules, without a framework or a bundler. Please keep
it that way: it is what lets someone fork the repository and have a working copy in
two minutes.

## Rules for changes

**Text from a trip file is untrusted.** A trip file can come from anyone. Everything
from it goes through `esc()` or `rich()` in `js/context/util.js` before reaching the page, and
values used in styles or URLs are validated in `js/trip/trip.js`. A new field needs both: a
rule in the validator and escaping where it is shown.

**Versions and merges must stay deterministic.** Two phones merging the same two
versions must end with the same trip and the same version id: the merge picks the
winner of a conflict by version id, never by which phone runs it. `test/versions.test.mjs`
checks it; keep it passing when you touch `js/context/version.js`, `js/trip/merge.js` or `js/trip/edit.js`.

**A join never makes a trip invalid, doubles a stop or loses what one side did.**
`test/merge-properties.test.mjs` holds the rules of `js/trip/merge.js` (written at its top)
on random edits made on two sides, and on three phones that edit, restore and sync in
any order: 400 cases in every test run, 20,000 more each week (`merge-fuzz.yml`). A new
kind of edit, or a new list in the format, gets its step in that generator in the same
change. A failure names its seed (`MERGE_SEEDS=1 MERGE_FIRST=<seed>` runs it alone):
fix the join, never the seed.

**The trip format is a contract, and it is content only.** A trip file says what the
trip is; how it looks (colours, map zones, labels, icons) is worked out by the app and
never goes in the file. Files written today must keep loading. Adding an optional field
is fine. Renaming, removing or changing the meaning of a field is a breaking change: it
needs a new format version and a conversion in `upgrade()`, the way format 1 becomes 2.
A value of `type` or `travel` the app does not know is a warning, not an error, so a
new kind of place needs no new format: add it to `TYPES`, with an icon in
`js/screens/icons.js` and a name in `js/context/i18n.js` (tests check both). When you add a field:

1. one entry in `FIELDS` in `js/trip/trip.js` (the checks and the JSON Schema follow), with
   a test in `test/trip.test.mjs`;
2. `docs/trip-format.md` (a test fails if a field of `FIELDS` is missing there);
3. `docs/creating-a-trip.md`, if the field changes how a trip should be written;
4. `examples/demo-trip.json`, if the field is worth showing.

Instructions for assistants exist once: the format in `docs/trip-format.md`, the
method in `docs/creating-a-trip.md`, the rules of the repository in `AGENTS.md`.
The skill and `CLAUDE.md` only point to them. Please do not copy their content
into tool-specific files.

Chat assistants (Gemini, ChatGPT…) do not clone the repository: they read one page,
if they can open it at all. That page is `llms.txt`, made by `tools/lib/llms.mjs`: the
format in short (`formatBrief()` in `js/trip/trip.js`, about sixty lines made from `FIELDS`:
every field), how to write changes, the guide and the example. The field reference
(`docs/trip-format.md`) stays for people: every line of `llms.txt` is read, and paid for,
by every assistant that writes a trip. It is published with the site and kept at the
root of the repository, because assistants open github.com pages more readily than a
small site; the app's message for an assistant points there. Never edit it by hand: run
`node tools/check-llms.mjs --fix` after changing `docs/`, `js/trip/trip.js` or the example
(`npm run check` fails until you do). When assistants keep making the same mistake, add
a line to the rules in `formatBrief()`.

**New files must be available offline.** If you add or remove a file of the app, run
`node tools/check-precache.mjs --fix` to update the list in `sw.js`. You never need
to touch the version: the build computes it from the content.

**Styles follow the design system** ([design/README.md](design/README.md)): values from the tokens only, the rules of the components, accessibility as part of each. A colour, a size or a duration is changed in `design/tokens.json`, then `node tools/tokens.mjs --fix`; `test/design.test.mjs` checks the contrast of every pair, in both themes. A change to what a traveller sees updates the rules and the page (`design/index.html`) in the same change.

**Interface texts go in `js/context/i18n.js`**, in every language. If you do not speak one of
them, write your best attempt and say so in the pull request. A test checks that all
languages have the same keys.

**No real trips, no keys.** Never commit a real trip file or an API key, not even in a
test. Use invented data, like `examples/demo-trip.json`. `npm run check` fails if it
finds either.

**No new network requests** at startup, and no third-party scripts, fonts or trackers.
Libraries are vendored under `vendor/` with their licence, and only when really needed.

**The Content-Security-Policy is part of the app.** It is the `<meta>` at the top of
`index.html`, and it says where the page may load code, images and fonts from and
where it may send requests. Keep it tight:

- no inline scripts and no `on…=` attributes in HTML: listeners are added from the
  modules. Never add `'unsafe-inline'` to `script-src`;
- a feature that needs a new host (a tile server, an API) adds that host, to the one
  directive that needs it, in the same change, with a line in the comment above the
  meta saying why;
- `npm run e2e` fails if the browser blocks anything while it drives the app, so a
  missing host shows up there. The Google map with a real key cannot run in the e2e:
  check it by hand on a copy with a key.

## The sharing service

A copy of the app can have a sharing service: accounts with passkeys, trips synced
between phones and shared with other people, chat apps linked to the account. It is
optional and separate. Its code is not in this repository; the app knows it only
through the contract in `js/context/share-api.js`, and nothing of it runs while `SHARE_URL`
in `js/context/config.js` is empty, as it is in this repository.

- **The contract is the only link.** Every route, its body and its answer are in
  `ROUTES` and `SHAPES`; the app checks every answer against them, and treats anything
  else as an error. Inside a version (`/v1`) the contract only grows: a new route or an
  optional field is fine, a change that would break a client is not.
  `node tools/check-contract.mjs` compares it with `contract/v1.lock.json` and fails on
  such a change; after an addition, `--fix` records it. `npm run check` runs it.
- **Tested against a fake.** `tools/e2e.mjs` runs the app against a fake service
  (`fakeService()`), which answers as the contract says and checks what the browser
  sends, passkeys included (a virtual authenticator). When you add a route the app
  uses, add it to the fake and a step that uses it.
- **Privacy, again.** Nothing goes to the service without an account the traveller
  made, and what goes is listed in the first promise above. A change that would send
  something else (an analytics call, a trip without an account) breaks that promise.

## Publishing

Work goes on `develop`; `main` holds only releases. Every push to `develop` is checked
(`.github/workflows/deploy.yml`) and, where the repository has a copy to try changes on,
published there ("Tascavia dev": `--name` and `--icons tools/dev-icons`, its own service). A
release is a pull request from `develop` to `main`, merged with a merge commit, then a
tag `vX.Y.Z` on `main`, which is published to GitHub Pages: checks, tests and the browser run again, then `tools/build.mjs`
fills in `js/context/config.js` from the repository's variables (`RESOLVER_URL`, `SHARE_URL`;
empty, the copy works without them), adds their hosts to the Content-Security-Policy,
and stamps the version of the offline copy. A fork publishes its own copy the same way,
with its own variables or none. Releases are numbered in `package.json` and described
in `CHANGELOG.md`.

## Testing a change on a phone

Phones are where this app lives, and where most surprises are. Before opening a pull
request that touches the interface, storage or the service worker, please try:

- iPhone Safari and the app installed on the Home Screen (they behave differently);
- Android Chrome, installed;
- airplane mode, after one online visit;
- light and dark theme;
- if you touched stops, versions or files: add a stop with +, save the file, load it on
  a second phone, change it on both, swap the files, and check both end on the same
  version (Trips shows it);
- if you touched the manifest or the stop form: on Android, share a place from Google
  Maps to the installed app.

To reach your computer from a phone you need HTTPS (service workers require it
everywhere except `localhost`). The easiest way is to push your branch to your fork
and let GitHub Pages publish it.

If you could not test on one of these, say so in the pull request. That is fine and
much better than silence.

## Adding a language

1. Copy the `en` block in `js/context/i18n.js`, name it with the two-letter language code,
   translate the values.
2. Run `npm test`.
3. Trip files can then ask for it with `"lang": "xx"`.

## Pull requests

- Against `develop`, one topic per pull request, with a description of what changes for
  the traveller.
- Screenshots for visual changes, at phone width. If the change is visible in the
  picture of the README, retake it with `node tools/screenshots.mjs` (it needs
  Chrome or Chromium, and only ever loads the example trip).
- `npm run check`, `npm test` and `npm run e2e` pass.

## Reporting a problem

Open an issue with the phone model, the browser, whether the app was installed on the
Home Screen, and the steps to see the problem. **Do not attach your real trip file**:
reproduce the problem with the example trip, or with a file where names and places
have been changed.

To report a security problem (for example a trip file that can run code in the app),
please use GitHub's private vulnerability reporting on this repository instead of a
public issue.

## Licence

By contributing you agree that your contribution is released under the
[MIT licence](LICENSE) of the project.
