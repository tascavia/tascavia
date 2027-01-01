# Tascavia's design system

How Tascavia looks and behaves, for every screen and every component, today in the web
app and tomorrow in native ones. The rules are written as behaviour, not as CSS, so a
native app can follow them too.

- **`tokens.json`**: the only source of colours, type, space, shapes and motion
  ([W3C Design Tokens](https://design-tokens.github.io/community-group/format/) format).
  `css/tokens.css` is made from it: `node tools/tokens.mjs --fix` after a change
  (`npm run check` fails until you do). Names say what a value is for, never what it
  looks like.
- **`test/design.test.mjs`** holds what can be checked: the contrast of every pair in
  both themes, the colours of the map, and the styles that may only use tokens.
- **`tools/e2e.mjs`** checks the rest in the browser: names, states, sizes, focus.
- **`index.html`** (published at `/design/`) shows it all: the tokens, their contrast in
  the theme chosen, and every component drawn with the app's own styles.

A new component says, in its comment, which rules it follows. A change that breaks one
needs a reason in its pull request.

## The rules

**R1. One element, one action.** Everything that can be tapped does one thing, and it
is clear which. A closed stop: tapping it opens it; held, it comes off, to be put
elsewhere (DR1); its circle marks it done. Going
there (Map, Directions, its page) lives in the opened stop; changing it (Edit, Skip,
Alternative) and what is known of it, in its ⋯ (SM7).

**R2. Little on screen; actions grow only by opening.** A closed stop shows its time,
name, place, one signal and its circle. Opened: "Go" (leaves the app, ↗), and one ⋯
under the circle for the rest (SM7): no row of words to change it.

**R3. One main action per screen, and it depends on the moment.** One filled element in
the accent colour. On a day, adding is the last row of the list ("+ Add a stop ·
Paste"), every day; on the day itself the next stop's bar is the one thing floating.
Nothing else floats: a "+" over the stops covered them and said again what the last row
says.

**R4. Three weights of button; the weight says the consequence.** Filled: the main
action. Outlined: an action that changes the trip. Text: add, open, cancel. Changes for
everyone on a shared trip ask first, saying who will see them.

**R5. Narrow places hold only values from a known set.** Never free text where the
width is fixed: nothing wraps, nothing is cut.

**R6. At once, then the content.** A sheet or a page appears on the tap (the first frame
within 100 ms) in its final shape; slow content (history, search, weather) arrives
inside it without anything jumping. Long lists are drawn in parts.

**R7. Motion explains, it does not decorate.** Three durations: a change of state, a
thing opening in place, a thing coming in (`motion` tokens). What has no action does not
move. With "reduce motion", things only fade.

**R8. It explains itself.** No paragraph of instructions on a screen. If something needs
explaining, change the thing.

**R9. For everyone.** See "Accessibility" below: it is part of every rule.

**R10. Tokens only.** Styles use the tokens. `test/design.test.mjs` counts the values
the older styles still have of their own: the counts may only go down.

**R11. The map is always light.** In the dark theme everything darkens but the map: a
dark map cannot be read outdoors. Pins and lines keep the light colours; the frame
around the map follows the theme.

**R12. No arrows to open in place.** What opens says so by what it hides: "+2" beside
alternatives (and only there), "and 2 more" on the day's line, a description ending in "…". Opened, it closes
with "Close" or a tap on its heading. A sign remains only for what leads elsewhere (the
trip's title opens the list of trips) or out of the app (↗). No Back links: the circle
of you opens You, and on You it is the way back.

**R13. Distinct stops, read at a glance.** Every stop is a card of its own; the line of
the day joins them in the gaps. Inside, in the order they are looked for: the time
(marked, above) and beside it, in signs (LD5), what one does there and how one gets there, the
cost; the name (the strongest, full width, at most two lines, whole when opened), the
place (the area first). On the left only the number.

**R14. On the day, the list starts from now.** When the day shown is today (in the
trip's time zone), the list scrolls to the next stop, with the one before just visible;
a "now" mark on the line says the time and how long until the next, when it has an hour
(a part of the day has none to count to: "next: …"); the next stop is
open; the stops done today are compact. It scrolls when the app opens and when it comes
back, never while the traveller scrolls. Other days, and after the trip, every stop has
the same shape.

**R15. Full, dots, dashes.** Three strokes, three meanings, in the list and on the map.
Full: what is there and ahead. Dots: where you have already been. Dashes: what is not
there yet (a choice to make, an option not chosen, "+ Add a stop").

**R16. No links for actions.** Blue and underlined is a link inside a text, and only
that; what leaves the app keeps its ↗. An action is a button: the text weight (R4) is the
text's colour, semibold, no underline, 44 points, "+" before it when it adds. A choice of
two is a choice (a segment); an action that changes the trip for everyone is outlined; a
line that can be changed is itself the button.

**R17. What belongs together is closer.** Four spaces, by what they separate (tokens
`--gap-*`, on the scale): tight, 4, an icon and its label, a title and its line; related, 8,
within a group (buttons in a row, a label and its field, a text and its action); group,
16, between the groups of a sheet or a card; section, 24, between sections. Nothing that
can be told apart touches. `test/design.test.mjs` counts the spacings written by hand:
they may only go down (198 on 25 November).

## Brand

The icon (`icons/icon.svg`, its source; the PNGs are made from it) and the logo, the icon
with the word beside it (`icons/logo.svg` on light grounds, `icons/logo-dark.svg` on dark
ones). The name: *tasca*, the pocket, and *via*, the way.

- **BR1** A stitched pocket with the trip's things in it (a map, a boarding pass, a
  passport): what the trip keeps, its history, and what is travelled together, sharing.
  On the pocket the way, sewn: a running stitch as fine as the pocket's own, from a rust
  knot, and the needle hanging from its thread. No word on the icon: it reads at every size.
  The logo adds "tascavia" in Inter Bold, drawn as paths, its i dotted with the rust knot;
  the Welcome screen shows it.
- **BR2** Its colours are tokens (`brand`): a deep bottle teal for the ground, close to the
  app's ink so the icon sits with its black buttons, the deeper pocket, the cream of the
  stitching and of the word on dark grounds (ink on light ones); the same in both themes. Inside the app the days and places keep
  their own colours.
- **BR3** Full bleed, never a frame: iOS and Android round it. The logo centred, the same
  ground above and below (and on both sides); the maskable icon keeps the pocket inside
  Android's safe circle; Tascavia dev adds an ink DEV band (`tools/dev-icons`,
  made the same way).
- PNGs: `rsvg-convert -w 512 icons/icon.svg -o icons/icon-512.png` (192, 180 for
  `apple-touch-icon.png`), and `icons/icon-maskable.svg` for `icon-maskable-512.png`. Until
  29 November 2026 the app was TIMP and the word on the pocket was "timp".
- **BR4** In the app the pocket has one place and one meaning: the sign of Info, in the bar of the days.
  On the days it is buttoned, flap and button, a line like the other signs (without the flap it reads as a
  crest); on Info the flap lifts and the map, the ticket and the passport come up out of it, in the logo's
  colours (`map` and `passport` too; `--dur-expand`, `--dur-enter`). Never a decoration elsewhere.

## The line of the day

Every city is a line, every stop a station, as on a metro map. The line takes the
city's colour (`city` tokens); a station shows the stop's number in the colour of what
one does there (`place` tokens), the same sign as on the map. Behind you the line turns
to dots; ahead it stays full; "now" is the accent's dot.

- **LD1** The line starts at the city one wakes in: a ring in its colour, its name, its
  weather (WX1). Where the day goes to another, one more ring, and the line changes colour
  there; a place nothing names has its distance for a name ("47 km"). It ends where one sleeps: a card like a stop's, a bed for its number, "Night" for its
  time, no circle (nothing to tick). It opens as a stop does (R2): its note, its address, Google
  Maps and Directions from the day's last place, its ⋯ to edit it; a night in words ("Night
  train") has nothing to open. The next day's first Directions leave from it.
- **LD2** What moves the line is where one is, never a name: a day called Sintra with a plan in
  Cascais goes to Cascais. No field says it: it is worked out (`js/trip/areas.js`) from what the
  trip has, the same for a village and for Tokyo, in any country. One wakes where one slept, in
  the city of the first day with that place to sleep, and goes back there when one sleeps there
  again. Each stop is where, in this order:
  1. its address says: a city of the trip, by its name, by the towns said around it (Lisboa for
     "Lisbona", 鎌倉 for Kamakura), or the plan's name; far from there, the position wins, and
     the name is not said either: "University, Sintra" put on the map in Coimbra is elsewhere;
  2. it is nearest to, within 12 km (20 when no address says another town; where the trip begins
     and ends, 60; an airport, 100). A city goes as far as its own stops do: 4 km a village, 12
     Tokyo. A plan's name is a place too, when half its stops say it and are out of the city;
  3. the town of its address is, one no day names; without an address, a place with no name:
     none is made up;
  4. those around it are, when it says nothing: as the stop before it, up to the next train; with
     nothing known, both rings are at the top.

  Where a city is, say all the stops of the trip with its name in the address, whatever their day is called: a
  whole address most, a name and a town less, least the guess the form writes by itself. One stop put elsewhere,
  on a day called so, does not move the city.

  Days all far from one middle, and no address with their name ("Algarve"): it is an area, and
  covers them. What changes with the country is how an address says its town: a line in
  `js/trip/places/countries.js`, an address in `test/towns.json`. Europe and East Asia are whole
  there; the rest of the world grows by adding to them.
- **LD3** Under the days, never on them, one line too, a piece for each city, with its name,
  which stays in sight while the days scroll: under its number a day has the colour of the
  city it is spent in (its own if it goes there, else where most of its stops are), for the quarter at its edge that of the one it comes from or goes back
  to. Shorter than three quarters of a day, a piece has no name.
- **LD4** What one does there has five colours, for eight kinds: see (sight, museum), eat, be
  outdoors (park, view, walk), buy, sleep; grey for no kind. The same at any hour, in the
  list, on the map, in the costs. The sign beside the time says it to who cannot tell them.
- **LD5** A sign has one look wherever it is, a card, the form, the costs, the map (`signHTML`,
  `js/screens/icons.js`): what one does there in its number's colour, a little lighter on dark;
  how one gets there in grey, being neither a kind nor a city.
- **LD6** One axis from top to bottom, to the phone's own pixel: every row of the line has a
  card's border, seen or not (a border is rounded to whole pixels, a padding is not).

- **The circle**: to do (an empty ring), done (a full tick in ink: green means "in
  order", booked), skipped (a dash; the name struck through; the route leaves it out).
- **Stations**: to do (the kind's colour), done or skipped (empty, grey), without
  a position (crossed, no number; a tap finds it).
- **A group of alternatives** is a station like the others: drawn where the day goes to
  it (its chosen option's place, so the numbers stay in order; still to choose, where its
  first option is, open: its line dashed, a circle for each option and none for the group,
  which is no place), and behind you its line turns to dots too.

**One colour, one meaning, per shape.** Accent: now and the main action. City: the line
(where). What one does: the circle (what). A tinted box: something to do about it. Ink: text, and done. Yellow, green, red: attention, in
order, error. The accent belongs to none of the palettes.

## On the day (travelling)

- **V1** The day starts from now (R14).
- **V2** The main action changes with the moment (R3).
- **V3** The next stop's bar appears at the bottom, within reach of a thumb, when the
  next stop's card leaves the screen; it goes when the card comes back. Number, name,
  time, how long until it, distance; "Directions" from where you are; a tap on the rest
  brings back the card.
- **V4** Distances from your position, if you give it to the app: asked the first time
  it is needed, saying why; it stays on the phone. Without it, from the stop before.
- **V5** In the sun, tired, one hand: time and name always in full ink (7:1), the name
  at least 15 points; the actions of the moment at the bottom; no hidden gesture for
  anything important.
- **V6** No reproach: stops left behind do not warn and do not move.
- **V7** Offline, the whole day works; the map becomes the sketch.
- **V8** A choice still to make that is the next stop shows time, cost and distance for
  each option.

## Time and the parts of the day

- **T1** A stop's time is a clock time ("09:30") or one of seven parts of the day:
  sunrise, morning, midday, afternoon, sunset, evening, night. A form offers only these;
  nothing in between, so a time never wraps.
- **T2** A part is shown by its name in the app's language; sunrise and sunset add their
  real time where the day is ("Sunset · 20:12"). A word written before ("Evening",
  "Pranzo") is shown as its part; a word that names none, as written.
- **T3** A part has its sign before the name: the sun on its arc over the horizon
  (rising, morning, high, afternoon, setting), then the moon (evening, night). One
  family, in ink. From sunset on, the sign takes the place of the moon after sunset:
  never both.
- **T4** For order and for now, a part counts from its start (`js/program/parts.js`): sunrise and
  sunset from the real sun, the others from fixed hours around them.
- **T5** All day is no time: the stop goes at the top of the day, before the timed ones.

### A time asked

One window for it (`js/ui/clock.js`), the app's own: on Android the browser's time field opens
the system's clock, whose Set button falls off narrow screens, and a page cannot change it.

- **TI1** The form has one button, the time; it opens a small window, low on a phone, where the
  thumb is: only the time, "Cancel" and "Set 14:30". Closed any other way (Escape, back, a tap
  outside), nothing has changed.
- **TI2** Two wheels, hours and minutes, going round for ever. They turn with the phone's own
  scrolling, so their momentum is the system's, on Android and on an iPhone; at rest, always on a
  number. One above or below, tapped, comes to the middle.
- **TI3** Minutes by five, or by one ("5 min · 1 min"): by one at once for a time that needs it.
- **TI4** Under them the day, a bar with its stops, their numbers on them, the night darker, and the
  time across it. A tap or a finger along it changes the time at once, by five minutes, and the wheels
  follow; by the keyboard its arrows, Page for an hour.
- **TI5** Each wheel has its name and value for a screen reader; arrows turn it, digits write it.
  With Reduce motion it jumps.
- **TI6** In the form, one line: the time first, with its clock, then the seven parts of the day (T1). The dark
  one is the answer; nothing says first "how". A tap on a part takes it; one on the time opens the
  wheels, and only Set takes it. With a part chosen, the first chip says "Time". The chosen one comes in
  sight by itself; the line fades at its edges as the days' (ST2).
- **TI7** An opened stop's time is a button, for who can change the trip: the same words in the same place,
  something light behind them, which takes no room (what follows leaves it, closed too): nothing on the line moves as it comes; its touch is 44 px, more than it looks. It opens the window; Set
  saves, with Undo, and the stop goes where its hour is and stays in sight. Without a time, "Add a time".
  Not on a closed stop: there a tap opens it.
- **TI8** Under the bar, what the time means, as it changes: the stop before and the one after, with their
  numbers, how far they are and how long from them. Then what does not add up, the worst first, two at most:
  impossible (WT1), another stop at this time, closed that day, little time (WT3), booked at another hour,
  outdoors in the dark. How long a visit takes and when a place opens the app does not know, nor says.
- **TI9** The window never changes its size, in any language: what an hour means has a room of its own, two stops and
  two lines, each said in one; its two buttons are as wide whatever the hour or the words.

## A stop carried with a finger

Another hour for a stop, by putting it where it goes (`js/screens/carry.js`; the gesture, `js/ui/lift.js`). What it asks and what it
changes are those of the stop's time (TI7): whoever cannot carry has that, and everything here can be done there.

- **DR1** Held for half a second a stop comes off, for who can change the trip: from anywhere on a closed card, from its upper part when it is open (below
  are its links, and words to select). Its card stays where it was, pale; under the finger, a line: its number, its hour, its name, over the finger to
  be read. A tap, a swipe of the list and a hold let go at once do what they did. Meanwhile nothing else on the page moves, nor is drawn again.
- **DR2** The page stays still under the finger, and goes by itself near the top and the end of what is seen, faster the nearer; it stops as the finger leaves.
- **DR3** Gone past a stop, in the last quarter of it, a room opens there, after it or before it going up, and the line says the hour it would have: halfway
  between the two around it, an hour from the only one. Until then the stop stays still under the finger. Over its own place, no room and its own hour. The list keeps its order: at the same hour as another, it is where it was put.
- **DR4** Let go, the window of its time opens with that hour and what it would mean (TI8); the hour can still be changed. Set saves, with Undo. Cancel, or a
  call, Escape, another page while it is carried: as it was, and the line goes back to its card.
- **DR5** Held still over another stop, in the middle half of it, a little longer than to read an hour, that one is lit, and over it "An alternative to …" with its name, which the line covers;
  its hour is on the line. Let go, the same window, with that one taken already (P10). Near its edge it is the room beside it one looks at, and nothing is lit.
  A little further it is still lit; away from it, a room again.
- **DR6** A group of alternatives goes whole, from any of its options: each as far from the others as it was. It is no alternative to another stop; a stop put on a group
  is one more of its options.
- **DR7** A phone that can, says with a tremble that it has come off; an iPhone cannot, for a page: what is seen says it all. With Reduce motion nothing glides.
- **DR8** To another day: the day in its form, or "Copy to…".

## Alternatives: for everyone or only for me

A group of alternatives is one card: the option chosen, "+N" and the others' names;
opened, every option a stop of its own, its circle in place of the number. A shared trip has two layers, never more: the group's
plan, in the trip, and mine, only where I differ, on all my phones and nobody else's.

- **P1** An option's circle shows it in the day, on this phone only (G3); the option in the
  day has the stop's number in its circle, the others an empty one: the number moves to the
  one looked at, which stays as it was, folded or not (TM12). The numbers, the line, the
  map, "✓ done" and the costs follow it; nothing is
  saved or sent. "Choose" on it, beside its time and name and no taller than the two (never inside the
  name, over nothing), and the one chosen checked ("Chosen"), a tap on which
  goes back. "Choose" asks its reach: on a shared trip Cancel · Only for me · For
  everyone, the safe answer first. A tap on the option's name opens it like any stop
  (R1): its signals, description, cost, Google Maps and Directions, Edit; never Skip, it is not in
  the day. Who goes there under its name, in words ("ugo is going", G2): who chose it,
  or who follows the group to the group's option; never the one looked at here.
- **P2** No question when there is one answer: a trip of mine only, the trip changes;
  locked, only for me at once, said with Undo (read only chooses nothing, RO1); the group's own option
  again, back to it; my own again, nothing.
- **P3** Mine is marked: the circle of you and "Only you" (never the circle alone, A8);
  under it, quietly, "The group: …". Opened, the group's option says "The group's". The
  number, the line, the map, the next stop and the costs follow mine.
- **P4** A plan the same way: a tap on it shows it here (its stops not ticked nor skipped,
  no next stop's bar), "Choose" at the end of the plans' row; the plan I go with is
  checked. Mine only for me: "The day goes with …" says the group's. The plans in one
  row, sideways when long, the one shown in sight.
- **G3** Looking lasts while on the day: another day, or the app opened again, and it is
  what was chosen again. Never in the trip, never in my marks, never read by a chat.
- **P5** The group moves after me: mine stays; if the group comes to mine, or mine is
  deleted, the difference goes by itself.
- **P6** Ticks and skips are mine too, on all my phones; a published page sees the
  group's plan only; a chat I linked reads my ticks and skips as my phones show them (the
  group's, when I joined Ticks for everyone), nothing else of the group.
- **P9** An option goes out of its alternatives from its menu ("Remove from alternatives"): a stop of the day, at its hour,
  with Undo. With one left there is no group. Its opposite is beside it in a stop's menu: "Add an alternative".
- **P10** A stop already there becomes an alternative to another from the window of its time: the one before or the one after,
  tapped, is taken, and the button says so ("Alternative 13:15"); the hour can still be changed, for the options of a
  group need not have the same. Nothing changes until the button. The day goes where it went: the other is the one chosen.
- **P7** A group's name is changed in any of its options' form ("Group"), for all of them;
  a name the day already gives another group is refused.
- **P8** A day's plans are renamed in the day's form ("Plans": a field each), or taken away (PA4).

### An alternative day, by hand

One more plan for a day (`js/screens/plan-editor.js`): the format has had them from the start.

- **PA1** "Add an alternative day" in the day's menu (SM9), and a "+" after the plans a day has.
- **PA2** One sheet: its name (three ready), the name of the day as it is now, only the first time,
  and where it starts from: a copy of what is on screen, another day's stops, nothing. Two plans
  of a day never have the same name.
- **PA3** Made, it is looked at, not chosen (G3): the day goes where it went until "Choose", and a
  message says so. From nothing, its first stop is asked at once, and the plan is made with it.
  Copied stops follow CP2; the groups they are in stay.
- **PA4** Taken away in the day's form, a ✕ each, asked with how many stops go; done with Save. One
  left: a plain day again, its ticks kept.

## What the group sees

On a shared trip, each person decides what the others see of their own choices (P1–P6).

- **G1** Two boxes per trip, in the trip's sheet under its rows, on a trip shared with
  others: "Receive from the group" (ticked to start, T5) and "Where I go" (unticked).
  Never a question at each choice or tick.
- **G2** Where I go: the options and plans I chose only for me are seen by the trip's
  people: under each option "ugo is going" (one line, no circles: said once), their
  circles on each plan; mine says "You and ugo"; following the group, a line says who goes
  elsewhere.
- **G3** Done with the group: ✓✓ on every phone that receives the group, who made it
  under the stop's name (said to a screen reader); a tick of mine stays mine (T1–T5).
- **G4** Seen by the trip's people only: never a linked chat, a published page, a file.
- **G5** Unticked or off the trip: my choices leave at once; what was done with the group
  stays the group's.
- **G6** Without an account, nothing of this.
- **G7** Many people: three circles (a plan), then "+N"; two names, then "+N"; every name
  said, and all of them in an option's line.
- **T1** One tick, ✓: done by me. A tap on an empty circle ticks it at once, on any trip;
  seen by nobody else.
- **T2** Two ticks, ✓✓ (a pill): done with the group. Under the stop's name who made it,
  when not me; "Done with the group, by ugo" to a screen reader.
- **T3** On a trip shared with others that I may change (a lock leaves ticks), a tap on a
  ticked circle opens the small menu (SM1–SM6): on ✓, "Done with the group" · "Not
  done"; on ✓✓, "Not done by me" · "Not done by the group". Under each line for the
  group, who it reaches (G7); at its right, the mark it leaves. A trip of mine only: a tap
  on ✓ takes it back, as before.
- **T4** "Not done by me": my circle empties, the group keeps it for the others, and it
  does not come back by itself. "Not done by the group": gone for everyone, my ✓ stays;
  said with Undo. The group's mark comes into my circle once; taken back by the group,
  it goes from my circle only when it was the group's that ticked it.
- **T5** Receive from the group, mine to decide: off, the others' ✓✓ do not reach my
  phone (and an alternative chosen for everyone leaves mine where it was); on again, what
  the group did meanwhile comes.

## Read only

A trip shared with me read only is to look at (5.3). To do anything with it, a copy of
my own.

- **RO1** Nothing to change: no Add, no Edit, no Skip, no Choose, no ticks, no expenses.
  A tap that would change it says so, with "Make a copy".
- **RO2** One way to act: "Make a copy", in the day's line and in the trip's sheet. The
  copy is a trip of mine: on my account, synced, mine to change and to share again.
- **RO3** The copy takes the trip as it is now, and my marks on it (ticks, choices only
  for me, private expenses). Not the owner's next changes: said when it is made, with
  its name to choose. The original stays among my trips, to look at.
- **RO4** Nothing lost: a trip read only with changes or marks of mine on this phone
  (5.2 and before) becomes, at the first sync, a copy with them, said once with Open;
  the original goes back to the account's version.
- **RO5** The owner changes what each person may do in the Share sheet: under each,
  "Can change" · "Read only", the one pressed is it; at once, with Undo. Made read only
  with changes not sent yet: the same as RO4, a copy.
- **RO6** The lock is not read only: a trip locked stays mine to tick.

## Signals and warnings

Four levels: **error** (red; something failed or may be lost), **attention** (yellow;
it may leave you at a closed door), **to know** (grey), **in order** (green). The level
gives the colour; the kind gives the icon (a calendar for a closure, a cloud for the
weather, a ticket for a booking, a fork for a choice). Four places: the app (a strip
under the bar, one at a time), the day (one line that opens for what to act on, tinted, over
the stops; one for what is only to know, under them, after the day's cost), the stop (one
signal), the moment (a message that passes, with Undo when there is one).

- **W1** Every warning says what to do, or why it matters.
- **W2** One fact, one place.
- **W3** Warnings end: a stop done or skipped, a day gone, a decision taken. A decision is of the stops it was taken on:
  positions looked for and left out are of those stops, not of the day; the day's menu looks for them again.
- **W4** The trip's own label (`tag`) stays free text, in "to know", last.
- **W5** Several signals on one stop: closed, all of them, each in a few words, the most
  important first (closed, impossible to reach, booking needed, weather, choice, little time, booking advised, label, booked);
  opened, in full, one per row, each with its action. A label that says it is booked ("Booked,
  12:06") is the sign of the booking, said once (W2). Never "+N", which is for alternatives.
- **W6** A passing message (at the bottom) goes by itself: four seconds, or the time to read
  it, and at the first thing done elsewhere on the screen (a touch, a key, a scroll), once it
  could be seen; with an action (Undo) ten, with a ✕, whatever is done meanwhile. A finger or the
  focus on it keeps it. What it
  offered is never only there: the history undoes, the trip's card says what is not
  saved.
- **W7** A page that cannot be drawn says so in its own place, never leaving another's there, and stops nothing else: the
  other pages, sync, updates. A day keeps its stops in plain words: time, name, address.
- **UP1** Over an open sheet a message can be touched, not only seen; the sheet closed, it is on
  the page.
- **UP2** A new version of the app is downloaded by itself and offered when nothing is open and no
  other message shows. It can wait: on You the version is in a box of its own, with a button:
  "Check for updates", or, when it is there, "New version ready" with Update. Closed and opened again, the app is the new one.
- **UP3** Updating loads the page again: never under a sheet, what is being written is kept.

## The weather

A signal like the others (W1–W5), from MET Norway through Tascavia's service (`js/trip/weather.js`).

- **WX1** The weather is a place's, not a day's: each city of the day says its own, at the
  right of its name on the line (LD1): the sign of the worst sky from 8:00 to 20:00 and the
  lowest and highest temperature, in °C ("14–19°"); words for a screen reader. Nothing to tap.
- **WX8** The hours of light are always in the day's row (TM10): sunrise where one wakes,
  sunset where one is when the sun sets (an evening flight changes nothing). They have the
  sun's arc over the horizon (T3), never the weather's sun with rays: two signs, never one
  for both.
- **WX2** A warning only where it changes something: a park, a view or a walk, at its time
  (a clock time and the hour after; a part of the day, its window; all day, 9:00 to
  19:00). Storm, rain (1 mm in an hour), strong wind (10 m/s): attention; heat (35°) and
  cold (−5°): to know, with what to do. A museum in the rain says nothing. The forecast is
  that of the place the stop is in; without a position, of its city.
- **WX3** The day's line says the first and how many stops, after closures and bookings;
  with another plan, its action is that plan.
- **WX4** Only today and the next 3 days. Further away, nothing, not an empty place.
- **WX5** A forecast is asked again after an hour and trusted 12 hours; older, nothing.
  MET Norway is named under You, About.
- **WX6** A day gone keeps the last forecast it had, quiet, beside the city it was spent in: its sign and its
  highest ("☀ 21°", muted), "was 21°, sun" for a screen reader; a memory, on this phone,
  never a warning.
- **WX7** Only a place rounded to about 10 km leaves the phone, through the service, which
  asks MET at most once every 3 hours per place: never the trip, the account or who asks.

## The time between two stops

A signal like the others (W1–W5), worked out from the hours and the positions (`js/trip/journeys.js`).

- **WT1** Impossible (attention), only from 100 km on: nothing goes that fast, a train at 320 km/h, a plane at 950 and
  its 25 minutes from gate to gate, with all the time between the two hours, the visit too. It is a mistake, in an
  hour or in a position, and nobody can tell which: the stop says the distance and the time, with Edit, and nothing
  over the day says it again (W2). Each hour is on its country's clock, as the address says it.
- **WT2** When one cannot be there and back, and the day adds up without that stop, that one is the
  mistake: it says so, once, and the day's line does not go there (LD2).
- **WT3** Little time (to know), only nearer: less than a minute for each km, up to half an hour; out of an airport,
  twenty minutes more. Never on a train or a boat, which have their own hours. A delay is not guessed.
- **WT4** Knowing less never says more. How one goes, a country, a stop in between not said: the quickest it may be is
  taken, a flight, a border with its hour, a landing the day after. Nothing is said inside a city (12 km), of a part of
  the day, of two stops at the same hour or a little out of order, of a stop done or skipped, on a day gone, nor to
  who cannot change the trip. Better a mistake not seen than an alarm for nothing: `test/journeys.test.mjs` tries it on
  thousands of right days, with things taken away at random.

## Search

- **S1** One field, the whole trip: a stop's name, its local name, description,
  address, label and group, the plan, the city and title of its day; a day's notes by
  their own words. On the phone, offline (`js/trip/search.js`, no DOM).
- **S2** Letters without accents or case; every word typed must be found.
- **S3** A result is the stop's sign (its number in its kind's colour), its day and time,
  its name; the word found is marked, and where it was found when not in the name.
- **S4** A tap goes there: the day, the stop open and in view, the focus on it. An option
  not chosen: its group opened.
- **S5** In the bar, at once (R6): the lens becomes ✕, the field takes the title's place,
  ready to type; only the circle of you stays. The results fill a panel fixed under the
  bar, which scrolls on its own and never moves or changes size as one types (the
  keyboard comes and goes on a phone). How many were found is said (a `status`).
- **S6** ✕, Escape, the circle of you or another page close it; the focus goes back to
  the lens. One ✕ only: the browser's own "clear" is not shown.

## The map

- **M1** The same sign in the list and on the map: a station, the stop's number in its
  kind's colour; done or skipped, empty and grey; chosen, larger, with a ring.
- **M2** The map opens from the day's row (TM10), on a day only: a drawer right under the
  row, which pushes the heading and the list down and stays there, still, while they
  scroll under it. The row of days has the whole width.
- **M3** A pin, one action: its stop comes up just under the map, marked. No card on the
  map. A stop's number in the list is its pin: a tap shows it on the map, opened if it is shut;
  so does "Show on the map", first in the stop's menu. From the list,
  the stop stays where it is on the screen: the map opens at the size that lets it (half the
  screen, else a third), and it moves only if the map would still cover it, to just under it. The
  one chosen stays marked, its card and its pin, whatever is drawn again (its description opened, a
  tick, a sync), until another is, the map is shut or the day changes.
- **M12** "Map" is the app's own; what leaves for Google Maps says so ("Google Maps ↗", with
  Directions beside it).
- **M4** The lines are always there: full ahead, dots where you have been.
- **M5** Two controls on the map: top left, the whole day framed again; top right, my
  position (asked of the phone only then; it stays on the phone). Its size is the row's and the lip's (TM3): it pushes the list, the stop
  looked at stays under the map, and the map keeps what it shows (its top where it was).
  The day is framed in the part of the map that shows when another day, plan or trip is
  shown; a change to the same day keeps the view.
  Only the map zooms with two fingers: the app does not (A12). Zoom is with the fingers or the wheel. A day in more than one
  place: a row of their names, the cities' as in the list (LD2), a tap shows that one. Of two in one city the smaller, and a
  place nothing names, has its first stop's name. On the map, a finger moves the map
  or nothing, never the list: between the names it is the map's, on a name or a control
  it stays still.
- **M6** Without a connection, the sketch by itself, in scale, in the map's drawer: opened, pulled and
  shut the same way, fixed under the row, edge to edge, its pins as large as the map's. Pulled, its scale is
  still and more of the ground is seen, as on the map; let go, the pins go to their places for that size, as large all the way. A pin
  tapped is its stop (M3). Of more zones one at a time, by their names (the chosen one filled, as a day's plans), one with a single stop too. It says "Offline map". A phone may
  say it is connected and have nothing (a hotel's Wi-Fi, no data abroad): a map that does not come
  in three seconds, or whose tiles stop coming, leaves its place to the sketch, and takes it back
  when something answers.
- **M13** Without a connection too, the map is moved with a finger and made larger with two, around what is between them; two taps double
  it, a wheel as well. What is under the finger stays under it; let go while it moves, it goes on a little. The pins, the names and the
  lines are as large at every scale: from near, pins that were pushed apart go to their places. The list never moves with it (M5). Never
  smaller than all of it, nor past the ground kept, nor nearer than eight times. Once moved, "the whole day" comes where the map has it
  (M5), and the zone's name does the same; another day or zone is whole. A stop chosen in the list, its pin out of sight, comes to the
  middle, as near as it was. Pulled taller, it stays as near.
- **M14** Under the sketch, the ground: green, water, the main streets, the rails and the quarters' names,
  out of the map's own tiles, quiet under the pins, with who made them. To know where one is, not to find a
  street by its name. Within half a km of a stop the small streets too, drawn from near only: 3 to 40 KB a place, compressed, where the map itself is one or two MB. It reaches the drawer's edges at
  every size. Read only for the day that shows it. By day and not by map tile, shared between the days of a city: a tile is kept whole, and weighs more. Made by itself while there is a
  connection, once the page is still, for the open trip, one at a time, its days to come before those gone; not for who saves
  data. While it is made the circle of you has the arrow of something received (SY5), and You says "Offline
  maps: 3 of 15"; a day whose ground did not come in time says "Offline map, not downloaded yet". Stops changed without a connection: the ground of before stays, where it has half of the
  places or more, and it says "Offline map, stops changed", until the new one is there. Of a day with plans, each has its own. Kept for the open trip only: another one opened, or this one taken away, and it goes.
- **M7** Always light (R11), with its attribution.
- **M8** At once (R6): the stage has its size before the tiles come.
- **M9** Choosing a point (the stop form): the sign stays in the middle, the map moves.
- **M11** One map for the page: made once, kept when closed and across days, plans, trips
  and versions; only its pins, lines and travel icons are drawn again. Made again only for
  another kind (Google's key, the language of its names): with Google, each map made is a
  billed load, and moving, zooming or drawing on it is not. Far away (another city, another
  trip): a jump, never a flight (a flight loads the tiles of every zoom on the way).
  Drawn as little as possible, and counted in the tests: the day's pins and lines drawn
  again only when what they show changed (not for a version that changed a description,
  a sync, a stop opened, the page drawn again); a tick changes only the dashes; the map's
  size changes only at rest (before the drawer grows, after it shrinks), never while it
  moves.
- **M10** Under the bar, the map has an edge and a shadow: the list slides under it.
  Another size, opened or closed: the list is pushed, never covered, and the stop read
  first stays at its line, just under the map or the bar.
- **TM2** No List | Map in the bar.
- **TM3** Three sizes, the same on every day: about a third, half and most of the screen's
  steady height (Safari's bars coming and going do not change them), the largest leaving a
  stop's row of the list. Kept. Arrows on the row or the lip step them, gliding.
- **TM10** The days are a calendar, all as wide: the weekday and the calendar's day, the month beside
  the first day of a new one ("1 Jun"), nothing on a trip in one month (a published page with
  its dates hidden: the day of the trip); the trip's info apart, after a thin line. The day shown is
  in a box, which glides to the next one and comes to the middle; a page drawn again (a tick, a
  sync) leaves the days where the finger left them. Everywhere else
  a day is called the same (`dayName`, `js/context/util.js`): the chips of the forms, a button
  ("Copy to Sat 15"), a message, the costs; with its month on a trip in two of them. Under
  them, on a day, one row, fixed, 44 px, on one baseline: the hours of light (WX8), "Map" with a
  dash under it while the map is shut and "List" while it is open, what is done of the
  program shown ("✓ 2/6"). One dash for the drawer: the row's, moved down by the drawer's
  height, so that it goes with the drawer and lies on the lip while the map is open; it
  never goes and comes back (a move only, light). The heading is the day's title and its ⋯,
  nothing else. All of the row is the map's tab: a tap opens the map (the
  first size), and always closes it; pulled down, it opens and follows the finger. Its element stays the same
  while the drawer opens (Safari sends a finger's moves to the element it touched).
- **TM11** Under the map, its lip: a 24 px band with the row's dash on it, never on the map (its chips,
  credits and pins keep their taps). The map and its lip are one drawer, from nothing to
  the largest size: dragged (by the lip, or by the row while shut), it follows the finger
  both ways and pushes the list, the stop read kept at its line; let go, it glides to the
  next size the finger was going to (down: the one below it, so a short pull opens at the
  first; up: the one above it, or shut). That pull of the three sizes is the only jump
  allowed, and it glides. Its touch reaches 20 px down over the list: a tap there is the
  list's; a drag ending on the days changes no day. The map keeps its top through every
  change of its height (a size, a drag, put back after being shut): it never moves under
  the finger. What is pinned to the drawer's bottom (the zones' names) hides while it
  moves. The map inside is never resized while the drawer moves: grown before (to the
  size it goes to; to the largest when dragged), shrunk after, its top kept. Its shadow and edge
  come with its height: nothing dark under the row while it is thin. While it moves (a
  finger, a glide) the page is laid out once, at the largest height the motion reaches, and
  at each frame what shows is only moved: the map's box and what is in it (a window
  opening), the lip, the dash and all under it; the page is laid out again once it is still,
  where it was, nothing seen moving (laid out at every frame, an iPhone in Low Power Mode
  missed frames, 5.2.4). The page is drawn again only once it is still. Resized or put back on
  the page, the map is drawn again at once (an emptied canvas shows black for a frame on an
  iPhone otherwise).
- **TM13** A scroll in motion is the app's own (`glideTo`, js/ui/motion.js), a frame at a time, never the browser's
  smooth scroll: after one an iPhone's screen no longer follows what the page says, and a line being written ended
  under the buttons. A finger, a wheel or a key takes it over. Where the two stand is looked at by `npm run iphone`.
- **TM12** What the traveller looks at keeps its place on the screen while the page is drawn
  again around it: an option looked at or chosen stays where it was, the focus on it, its
  group changing above or below it (the page scrolls by as much as it moved); an option
  looked at is not unfolded by it (it jumped, 5.2.4). A group opened or closed keeps its
  top, also when closing takes it back to its chosen option's place in the day (an option
  looked at, at another time, had moved it: closed, it went down out of sight, 5.2.5).
  Looking changes no height: a group still to choose keeps its two lines and the day its "to
  choose", an option looked at is no choice yet (closed, it went down, 5.12.0); an option's mark ("✓ Chosen", "Only you") is the last of its
  time's line, a little apart; the line, which an option always has, stays one line
  whatever it holds (short of room, the cost gives way first, then the way there, the time
  never); "Choose" is no taller than the name's line.

## A stop's form

Adding a stop and changing one: the same sheet (`js/screens/editor.js`).

- **ST1** What, found: one field for a name, an address or a link. A name is searched with
  Search or Enter, never while typing (OpenStreetMap's rules), around the day first: up to
  three places, with their kind and how far; a tap on one shows it on a small map; its box
  (SH5) takes it (name, address, position, kind): the map closes and only it stays; its box
  again brings the others back, and the form as it was. A link or coordinates pasted are
  read at once, and the text stays in the field: the place it leads to is offered the same
  way, one row, which says when its position is being looked for, is only the area, or was
  not found (then "On the map" puts it there by hand). It is taken by its box, or by saving;
  a place shared to the app, or brought by "Paste", comes taken already.
  Search always searches again. The name on the sign is small and optional, under the field.
- **PL1** Where an address is, the app finds by itself: with the traveller's Google key first;
  else with the best service of that country or region, then the ones for everywhere
  (docs/address-services.md). Which one is never asked, nor a setting.
- **PL2** Around the trip first: "Via Roma, 3" is the one of the trip's town. An address that
  says its town and country is where it says.
- **PL6** A name is looked for the same way from the stop's form and from the day's "Find": around the day's stops, then in
  the day's city, then anywhere (the city first when the stops are far apart). One called just so, anywhere, comes before one
  with a word missing near by, which is to be checked (PL3); one with nothing of the name is not an answer.
- **PL3** A position is sure when the number and the street are those asked; else it is offered
  as "About here: check it on the map", never as the place.
- **PL4** A shop of a chain is taken by its name only a few steps from its address: the next
  one is another shop.
- **PL5** Around the traveller: sights and places to eat before the shop next door (the phone is
  some metres wrong), never what is no place to go (a fountain to drink, a car park, an empty
  shop). A name in letters they do not read comes in English, the one on the sign beside it.
- **ST2** When: the trip's days as chips, "+" last for a new day; under them, on a line of
  chips too, the time (TI6); a day with plans, its plan. A row of chips wider than the sheet fades at
  the edge it goes on past, never cut clean.
- **ST3** The rest, a row each with its value (nothing when empty) and a chevron that turns
  over when it opens, as the history's and the costs' (one sign for every fold), opened in
  place; one opened stays so until it is tapped again, but for those left above, out of sight, which close: the form
  stays short and nothing seen moves (of 279 taps tried on three phones, one at a time moved the row tapped 134 times,
  up to 331 px). Its value is not said while it is open. Kind, how you get there, booking, link, cost, closed on, description, position. To
  delete it is in its ⋯, not here (SM7). One of a few things is equal tiles on the whole width (`.picks`), with its picture over its
  name when it has one: the columns are fixed, so no language leaves a tile alone on a row (a word too
  long takes two lines in its own), and each is as big as a finger. A kind or a way chosen goes with another
  tap: no tile for "none".
- **ST4** The actions always at the bottom; the main one says what it does: "Add to
  Sat 15", "Add to a new day, Tue 18", "Save", "Move to Sun 16".
- **ST5** Before a stop goes to a day, what to know, once, under When: closed that day,
  booked (for the day it leaves), the time taken there, a choice of the same name there
  (`moveWarnings`, `js/trip/edit.js`). Nothing blocks.
- **ST6** A new day is the next after the last, in its city, said in a line.
- **ST7** Opened on a stop, the field shows its name; searching again changes name and
  position only through a place taken.
- **ST8** R16 in the form: no links; "+ A private cost" and "+ As on the sign" are text
  buttons.
- **ST9** Nothing written: the button beside the field says "I'm here" instead of Search. It
  offers, as a search does, the traveller's own position (called by its street) and the
  likeliest places around, four at first, with how many metres away. The phone's position is
  asked on that tap only. Its first answer is often hundreds of metres wrong: the good one is
  waited for (ten seconds at most), and what may still be off is said on the row, with "On
  the map" to put it right.

## A stop's link

One web page of the stop's own, besides its place on Google Maps (`js/trip/links/`).

- **LN1** Opened, a row after its signals and made like them: where it goes (the site's name, or
  its address without "www."; never "Link") and "Open ↗", "Search ↗" when it is a site's search.
  Only that opens it, as the action of every row. Not among Google Maps and Directions, which go to the place.
- **LN2** One to write, in a row of the form after Booking: pasted, nothing to choose. What it is
  for comes from the booking.
- **LN3** While a booking is to make, the page is where it is made: "Book ↗" in the warning and in
  the day's line, and only there (W2).
- **LN4** Only a page someone has seen: pasted, or found by an assistant. The app adds none by
  guess; a place to eat without one gets the search of Tabelog, Naver or Yelp, where they are used.
- **LN5** Closed, a stop does not change for having one.
- **LN6** Google Maps opens the place by its name and address; Directions go to the address.

## Moving days

A day's programme moves whole (`js/trip/edit.js`, `swapDays`, `moveDayStops`).

- **MV1** "Move day" among the day's own actions, at its end, with Edit day. One sheet,
  two ways (a choice of two): swap with another day, or move its stops to another day.
  There is no "+ Day": a new day is the stop form's "+" chip (ST6).
- **MV2** Swapping: the two days exchange title, city, stops or plans, notes; the dates
  and the nights (where one sleeps is booked for a date) stay. Said in a line.
- **MV3** Moving its stops: they join the other day in time order; the day left without
  stops goes, said before; the dates after it stay. A day with plans, or to one, swaps only;
  the other way is off, with why.
- **MV4** Before, what to know, a line per stop that has something (`moveWarnings`):
  closed on its new day, booked for the day it leaves; joining, a time taken there.
- **MV5** One version; the button says what it does ("Swap Sat 15 and Mon 17", "Move
  6 stops to Sat 15"); ticks, skips, private expenses and the plan looked at follow; on a shared
  trip, asked first (A9).
- **MV6** An assistant's changes that move stops: what to know, said once applied, with
  Undo.

## Copying a stop

To go back to a place, or to have it on two days and decide there (`copyOf`, `js/trip/edit.js`).

- **CP1** "Copy to…" in the stop's menu (SM7) opens the stop form filled in with it, on the next
  day; the button says where it goes ("Copy to Sun 16"). Saved, that day is shown, with the plan
  it is in.
- **CP2** Copied: all the stop says of the place, its link and its cost too. Not copied: ticks,
  private expenses, the group it was in. A booking is for its own day: on another it is to make,
  and the form says so.
- **CP3** In that day on its own, or an alternative to one of its stops: then it takes that stop's
  time, and the day still goes where it went.
- **CP4** Two stops from then on: one changed, moved or done says nothing of the other.

## A day's form

A day's own sheet (`openDayEditor`, `js/screens/editor.js`), on the stop form's parts (ST3, ST4).

- **DY1** What the day is about and its city first, always open. Under the city, the
  trip's cities as chips (two or more, five at most): one tap, one spelling, so a day
  keeps its city's colour in the strip.
- **DY2** The rest a row each with its value: where you sleep (name, address, its note:
  check-in, a door code), the notes (how many; one field each, ✕ takes one away, "+ Add a
  note" a text button).
- **DY3** The night of the day before, in one tap, when this day's is empty or different:
  "Same as day 3: Casa do Exemplo".
- **DY4** Cancel and Save at the bottom.
- **DY5** Delete the day is in its ⋯ (SM9), not in its form, and not there for the only day of
  a trip: it asks with what goes with it, counted (its stops, the ticked ones); private
  expenses paid there stay, no longer at a stop; the days after it keep their dates.

## An expense's form

An expense outside the stops (`openExpenseEditor`), the same parts.

- **EX1** Whose it is first: "For the trip" or "Only mine", with a line saying who sees it.
  A stop's Cost row is the same block (whose, then how much, large), twice when the stop
  has both a trip's cost and a private one.
- **EX2** What it was, then how much: the amount large, its currency, what it makes at
  home at that day's rate.
- **EX3** When it was paid: "Before" and the trip's days as chips (ST2's); "Before" opens
  the date, the day before the first until changed, with a pencil (not the phone's
  arrow). Paid at a stop, said under them.
- **EX4** "Add expense" or "Save" at the bottom; Delete the last row, asking; an error
  under its own field.

## Welcome and You

Welcome is the first screen, with no trip (`renderWelcome`); You is the account and this
phone's settings (`renderMe`). Tascavia's business: your travel agent is your AI.

- **WL1** The headline, on one line in every language (smaller when it is longer): "Your AI
  is your travel agent."; one short line under it; the name and icon small above.
- **WL2** One main action: Plan it with your AI (the assistant's sheet). No "by hand": the
  app pushes to an AI; the example shows what a trip is.
- **WL3** The account as two plain buttons right under it, Create account and Sign in, no
  text (only with the service; signed in, Welcome is not shown).
- **WL4** The rest in one quiet row of text buttons: See an example · Load a file · Paste trip.
- **WL5** Keep it on your Home Screen only when Tascavia is not installed, this phone's steps
  first, the other phone's folded ("Other phones").
- **YO1** You: the account first, as its card and rows.
- **YO2** This phone's settings as rows with their value, opened in place, one at a time:
  language, theme, your currency, the map (its key inside).
- **YO3** Keep it on your Home Screen as a row, only when not installed.
- **YO4** About last, small; with the service, links to the privacy policy and the terms of
  use.
- **YO5** Signing up asks to accept the terms: a box (16 or older, terms of use, privacy
  policy, both linked), required. When they change, or for an account made before them, a
  sheet asks once a session, not over another sheet: Accept, Not now.
- **YO6** Nothing blinks: a row's value stays until the new one comes, also from one opening of the app to the
  next, and only a change is drawn.
- **YO7** Signing out and exporting the data ask first: what stays on the phone and what has not gone yet; what
  the file holds, and that whoever has it can read it.

## Motion

Short, with the tokens (`--dur-state` 120 ms, `--dur-expand` 200 ms, `--dur-enter` 280 ms,
`--ease`), only where it says what happened; never in the way of the next tap. With Reduce
motion (iPhone, Android) everything is at once (tokens of 1 ms; the scripts ask the same).
Never vibration, never bounces, never a swipe to change day (V5).

**Light, for every phone.** A motion costs little: opacity and position are drawn by the
phone's graphics chip, a height asks the page to be laid out at every frame. So heights
move only where a thing opens in place in the page, for 200 ms, one element; a sheet never
changes height while it moves: it takes its new shape at once and moves to it (a sheet's
height moving stuttered on iPhones and on Android, 5.2.2). On a
phone that draws few frames (an iPhone in Low Power Mode draws 30 a second; the app counts
eight frames while something moves, `js/ui/motion.js`), motions are **light**: what opens in
place only fades in, a page, a sheet and a message only fade; the map's drawer
still follows the finger and glides: while it moves, nothing is laid out (TM11). Nothing to set: back at 60 frames, motions are full again.

Every motion of the app, in one place (the rules after it say why):

| What | Moves how | Time, curve | Rule |
|---|---|---|---|
| The map's drawer, by a tap or a key | its height glides (moved, not laid out: TM11), the heading and the list pushed with it; the map shows as it grows; its shadow comes with it | `--dur-enter` scaled by the distance (×0.45–1), ease-out | TM4, TM11 |
| The map's drawer, by a finger | follows the finger both ways; let go, glides to the next size that way | as above, from where it was let go | TM11 |
| The page under the drawer | follows it to the pixel: nearly shut, the drawer takes no more room than when it is not there (the page's gap after it closes with it), so nothing hops as it leaves or comes | with the drawer | TM11 |
| The drawer's dash | goes down and up with the drawer, from under "Map" onto the lip: one dash, never two | with the drawer | TM10 |
| A stop unfolded or folded | its card's height, from one to the other; its description's colour along | `--dur-expand`, `--ease` | TM6 |
| What the trip costs (Info) | its height, from one to the other | `--dur-expand`, `--ease` | TM6 |
| A row of You, a cost in your own currency, the other phone's steps | its height, from one to the other | `--dur-expand`, `--ease` | TM6 |
| A sheet | rises from the bottom, the page dims | `--dur-enter`, `--ease` | TM5 |
| A question | appears in place (opacity, scale from .96) | `--dur-state` | TM5 |
| A tick | the circle pops (.7 → 1.18 → 1), a ring goes out of it | `--dur-enter`, `--ease` | TM7 |
| Another page | slides from its side with a fade (28 % sideways, 40 px from above) | `--dur-enter`, `--ease` | TM8 |
| Another day | slides from its side (the next from the right) | `--dur-enter`, `--ease` | TM8 |
| A message | rises from the bottom | `--dur-enter`, `--ease` | TM9 |
| The day's line (its notes) opened or closed | its height, from one to the other | `--dur-expand`, `--ease` | TM6 |
| A group of alternatives opened or closed | its card's height, from one to the other | `--dur-expand`, `--ease` | TM6 |
| A row of a sheet opened or closed (one open at a time), a version in the history, the small map of a position found | opened: the sheet takes its new shape at once and moves up to it from where its top was; its Cancel and Save stay still at the bottom of the screen; the row opened fades in. Closed: nothing moves, the sheet keeps its height and its scroll. Taller than the screen, the row only fades in | `--dur-expand`, `--ease` | TM6 |
| "Map" and "List" in the day's row | change as the drawer starts to move, fading in | `--dur-state` | TM10 |
| Light (few frames) | what opens in place, a page, a sheet, a message: a fade only | `--dur-state`, `--ease` | Light |

- **TM4** A tap opens the map's drawer from the day's row, gliding to the first size, the
  heading and the list pushed down with it; another tap glides it shut. One motion each
  way, the same as a finger's, never a jump.
- **TM5** A sheet rises from the bottom, the page dims (a trip's ⋯ opens its sheet); a
  question appears in place.
- **TM6** A stop unfolds what it has to say from its title, and folds it back: one motion
  from its height to the other, drawn as it ends (nothing comes back after it); its
  description at the same place folded and unfolded, its colour changing along. What the trip
  costs, at the end of Info, the day's line (its notes), a group of alternatives, the rows of
  You, a cost in your own currency and a sheet's rows, the same: on a page, everything that
  opens in place moves its height; in a sheet, what opened fades in and the row tapped stays
  under the finger, whatever closes above it: the sheet keeps its height (SH9) and never scrolls
  back by itself. The room a row leaves at the end when it closes goes as soon as it is scrolled
  out of sight (closing a row pulled the form down, 5.2.4; growing, it took the row tapped up
  with it, 5.13.0). What opens and does not fit then slides up until it is read whole, its name
  never past the title.
- **TM7** A tick pops: the whole circle, with a ring going out of it.
- **TM8** The pages have places: Trips above the days, Info at their left, You at their
  right. Going there, the page comes from that side (Trips from above, Info from the left,
  You from the right), a short slide with a fade; back to a day, from the other side. The
  days are in a row: the next one comes from the right, the one before from the left.
  When the phone's own back gesture already showed the page coming (Chrome on Android,
  Safari: `hasUAVisualTransition`), the app does not slide it again. The page never gets
  wider meanwhile (`#app` clips it sideways, `overflow-x: clip`, so the row and the map
  stay sticky).
- **TM9** A message rises from the bottom.

## Sync

With an account, the trips go to it by themselves; the traveller must see at once where
they are, above all when the app opens.

- **SY1** The circle of you carries a sign: green, still (in step with the account: checked
  every 20 seconds), turning with an arrow while it syncs (SY5), amber (offline: the changes
  wait), red (it did not work, or a trip was refused), grey (not synced yet since the app
  opened). Its words go with the circle's name for screen readers. On You it is only the
  way back.
- **SY2** In words, with the same sign, on You under the account and on Trips: "Synced at
  14:52" (another day: "Synced on Dec 14, 22:10"), "Syncing…", "Offline: your changes go
  when the connection is back", "Sync did not work: it will try again · Synced at …";
  Sync now beside it.
- **SY3** The time of the last sync is kept on the phone: said as soon as the app opens,
  before the first sync ends; forgotten at sign-out.
- **SY4** Has anything arrived? While the app is open and in sight, every 20 seconds, and at
  once when it comes back: one call, a few bytes when nothing changed (the account's
  stamps). Never in the background.
- **SY5** Which way: ↑ on the circle while sending my changes ("Sending your changes…"), ↓
  while receiving ("Changes arriving…"), ⇅ both. The open trip changed by someone else:
  "«Trip» updated", once.
- **SY6** After a change here, only the trips with something to send go, four at a time;
  Sync now and a first opening go through all.
- **SY7** The time is said once, at the top of Trips (and on You). A trip's card speaks only
  of its own: "To send", "New changes", or "Updated 3 days ago" when more than a day.
- **SY8** Only the open trip is fetched by the checks: another trip with something new is
  marked on its card ("New changes") and fetched when opened. A
  trip new on the account comes at once, to be listed. My changes always go at once.
- **SY10** A trip of the account that is not on this phone comes at the next check, whatever was
  seen before: a sync cut short does not lose it. One taken off this phone stays away, and
  Trips says so, with "Bring back".
- **SY11** What is done here while a sync is on its way stays: a change is joined with what comes and
  goes at the next sync; a trip removed, or taken off the account, is not brought back. A form saved
  after another change came says only what was changed in it, not the stop as it was when it opened.

## Two changes at once

Two people, two phones, a phone and a chat: what was changed apart is joined at once and by
itself (js/trip/merge.js); a question is for the few cases where that is not enough.

- **CF1** Joined without a word: two different things of the same stop, two stops, the same
  change made twice. A stop that became another place on one side is that place whole, not the
  table booked nor the position of the one before; a cost keeps its currency.
- **CF2** The same thing said in two ways: the later change stays, the same on every phone. Made in the same
  instant, neither is the later: the id decides, the same for everyone. A phone with a wrong clock may win or lose
  by it: either way whoever comes second is asked.
- **CF3** Asked, then, of whoever comes second, only when it is worth it: the same field of a stop
  (time, name, address, cost, booking, tag, note), of a day (title, city, night) or of an expense
  changed in two ways; a stop that became another place while the other side changed its place;
  moved to two days; removed on one side and changed on the other (it stays). How one gets there,
  the type, a position, the pages: never.
- **CF4** A question comes of a change a person made, never of an answer; each is asked once. No
  loop, whoever answers what and when.
- **CF5** It never blocks: the trip is joined already, and closed without an answer it stays so.
  One window for all there is to ask: what I said, what the other said, which of the two is there now; "Keep mine" and "Use
  the other" (with the values, when short); never over a form or another question: it waits for
  them to close. What was changed again while it waited is not asked.
- **CF6** The answer is a change like any other, on the trip as it is then, with Undo. Mine: what I
  said. The other's: what it says now; changed again meanwhile, it stays as it is, and it is said.
- **CF7** The same answer of an AI pasted twice counts once, private expenses too: said, with "Apply again".
- **CF8** The history has a row for each change somebody made, the latest first (js/context/timeline.js). A
  join is not a row of its own: it is read as the later of the two changes, with who made that one, and going back to it is to
  the trip with both. What is not to be had (made on another phone, joined there) is told by what it brought.
- **CF9** A row of it answers "what was done, and where": the stop with its day (a copy has the same name), and from what
  to what, where a word is enough (time, name, cost, booking). Private expenses are in no version, and have a row each all
  the same, with a lock: when it was last written, in the app or with which chat (`at`, `via`). Nothing to restore there.
  "Now" is on the first row, a private expense or a version: how things are, with all that is under it.

## In the cloud, or only on this phone

Signed in, a trip of mine is in the cloud (on the account) or only on this phone
(`js/trip/cloud.js`, `js/screens/cloud.js`). The word is "in the cloud", of a trip; "account" is
what one signs in to. Without an account nothing of this is said.

- **CL1** A new trip goes up by itself while there is place for it, those not over first: nothing is
  asked. Nothing is ever taken off by itself.
- **CL2** Its card says it only when it is not there: "Only on this phone". Its sheet has the switch, the
  two places side by side, and under it one sentence: what that means, and how many are up there of how many.
- **CL3** Off the cloud: done at once, with Undo; asked first only when somebody loses it, by name, or its
  page goes. Sharing is offered only of what is there.
- **CL4** No place left: putting one up asks which one it replaces, those over first, then those nobody
  else sees. The one that leaves stays on this phone.
- **CL5** All of them together, from the first row of You: a box each, ticked in the cloud; full, the
  others wait and the line above says why.
- **CL6** A new trip that finds no place, or is too long, stays here and works as always: said once, in a
  card on top of Trips, with the way to make place.
- **CL7** Versions the account keeps the way of before, when they are many: a card on Trips says the trips can
  take less room and that nothing is lost; a tap starts it, the same line counts, the end says from how much to
  how much. It can stop at any moment. Below twenty versions nothing is said.

## Inviting to Tascavia

- **IN1** From You, a row with how many are left. A link for one person, sent by the phone's own sharing;
  until it is used it can be sent again from the phone that made it, or taken back from any.
- **IN2** The link opens the sign-up with its code written, and out of the address.
- **IN3** Used: "Has an account", never whose.

## Info

The trip's practical information (`js/screens/info.js`): what one needs in a hurry, on about a
screen, nothing that folds.

- **I1** Tiles. First the wide ones, read at a glance: where one sleeps, night by night, with
  each city's colour; who to call, a button for each number; what is said in a few words. Then,
  two by two, what is to be read: the argument and the names of its lines. What the trip costs last.
- **I2** Which one a tile is comes from its lines, never from its name (it is written by who
  made the trip, in any language): a number to call; five lines at most, of 34 letters each; the rest.
- **I3** A tile with more to read opens a sheet with its texts whole; one that says everything
  opens nothing. In it each line is a card of its own: its name first, then what it says in ink; a number to
  call beside whose it is, the whole row a button. A place to sleep: its name with its city's colour, its nights, its
  note, and at the end its address with the maps at the right, in a row as a stop's pages (LN1). The same hotel at the
  start and at the end of a trip is two.

## Costs, your AI, devices

Info's costs (`costsSection`) and the account's sheets (`js/screens/account.js`).

- **CO1** Closed, the costs say the real total: "…" while the rates are on their way, never a
  sum short of them ("≈ $0").
- **CO2** Grouped lists: day by day, by kind of place, the expenses; one card each, a row
  each with a line between, its amount at the right, one line of title.
- **CO3** One list of expenses, the trip's and mine together by date, a lock and "Only mine"
  on mine; "+ Add an expense" its last row (R3).
- **CO4** A row by day or by kind opens in place on what its sum is made of: a line each, with
  its amount (by kind, its day too), to read: nothing there to tap, no jump to another page. The
  expenses are changed in their own list; a day is one tap away at the top.
- **AI1** Your AI among the account's rows, after the trips in the cloud (CL5), its value the chats linked.
- **AI2** Your AI's sheet: a row per chat (when it was used; opened, what it can do, since
  when, Unlink red and asked); none linked, how to link one, open: your app chosen (Claude,
  ChatGPT, Other), its two steps, the address with Copy, what to ask it.
- **DV1** Passkeys and devices as three rows with their value (passkeys, recovery codes
  left, devices signed in), opened in place; actions as text buttons, red when they cannot
  be undone, always asked.
- A sheet opens and closes its rows itself (`js/ui/sheet.js`): one open at a time.

## A phone by code

A phone joins an account with a code it shows, approved on a device already signed in
(`openSignInHere`, `openLinkPhone`, `openApprove` in `js/screens/account.js`; the service's
`src/core/links.ts`): how to add any phone, and how the app moves to a new address.

- **LK1** The new phone shows the code, the signed-in device approves it: never the other
  way, so nobody is asked to read a code to someone else. The code (`.lcode`): large, mono,
  in two groups of four, on one line at any width.
- **LK2** Approving shows who asks (the device, as its browser says, and when) after a
  warning in the warn colours (`.warns`), and needs the passkey asked again: Approve is
  disabled until the asker is shown.
- **LK3** A code works 10 minutes, once; the new phone follows it by itself and, approved,
  makes its passkey with one tap (iPhones allow a passkey prompt only on a tap).
- **LK4** The account's other devices are asked once, "A phone joined your account", with
  Remove it (red) and It was me; the passkey's row says "added with a code". Once means
  answered: the app closed over the question asks it again.
- **LK5** Sign in stays one tap; when this phone has no passkey of the account (the prompt
  closed or empty), a sheet offers the phone already signed in first, a recovery code last.
- **MO1** The copy left at an old address (`MOVED_TO`, `tools/build.mjs --moved-to`) says so
  once, clearly: a card (`.moved`) at the top of Trips and Welcome, with Open (the new
  address, in the browser) and How to move.
- **MO2** How to move fits this phone: with an account, three steps and Approve the new app
  (LK2); each trip only on this phone, with Save with its history, to load there.
- **MO3** The old address stays one month (until 26 December 2026), the whole app with the
  card.

## Sheets

A sheet comes up over the page for what is done apart: a form, the history, finding
positions, sharing, the account. One for all (`js/ui/sheet.js`).

- **SH1** One shape: from the bottom on a phone, in the middle on a wide screen; the
  title and × at the top (× says Cancel on a form), the actions at the bottom. A tap
  outside, × or Escape closes it; the focus stays inside (A4).
- **SH2** At once (R6): open on the first frame after the tap, in its final shape. What
  comes from far (the history, the people of a trip, passkeys, linked chats) arrives
  inside it; the sheet is as tall as ever (SH9), so nothing moves when it comes. The
  e2e measures the opening: over 100 ms fails.
- **SH9** On a phone every sheet is as tall as the others, whatever it holds: up to the bar of
  days, which stays in sight, with the day one is on. Its title (two lines at most) and × stay at
  the top, with an edge once something goes under them; its buttons at the bottom; the rest
  scrolls between. Lying down, almost the whole screen. In the middle of a wide screen, as tall as
  what it holds, but for one with rows to open or whose content comes from far. While one writes
  in it the page takes its colour and is not drawn: an iPhone lifts the sheet for the keyboard and
  shows the page under it. A question, the time, About and the small menus are not sheets: as big
  as what they say.
- **SH10** A text to write is as tall as what is in it, as it is written, up to eight lines: with
  the keyboard open that is what stays between the top of an iPhone and the sheet's buttons.
  Longer, it scrolls, and a thumb at its side says so and where one is (the only scroll bar of the
  app). It ends above the buttons, whatever is written. No corner to pull: an iPhone has none.
- **SH11** A description or a note holds 2,000 characters. From nine tenths on a line under it
  counts them; past them the line is red, and Save leads to the field instead of saving. Nothing is
  cut unseen, and one that was longer already may stay. What is on one line stops at 300.
- **SH3** Finding positions: one row, two actions. The tick takes the point found; a tap
  on the row shows it on a small map in the sheet, with the day's other stops around it
  (no leaving the app). Far from the nearest of them (over 30 km), and not in the day's city: unticked, and it says how far.
- **SH4** One main action that says what it does: "Save 2 positions", or with none
  ticked "Leave as it is"; saved as one version.
- **SH5** A choice in a sheet is a square box with its line (finding positions, publishing,
  with the group); the circle is only a stop done, in the list. One shape, one meaning.
- **SH6** No keyboard on its own on a phone: a form opens with nothing typed in, the
  keyboard comes with the field tapped (it would cover the sheet before it is seen, and an
  iPhone moves the page under it). With a mouse, the first field is ready. Where writing is
  the only thing to do (the search, a code, a note added, a text pasted), the field takes it.
- **SH7** A sheet opened from a row of another (a trip's sheet: Share, History, Lock,
  Delete…) and dismissed (×, Cancel, the backdrop, Escape) brings back the one it came
  from, drawn again with what changed; done (saved, made, sent), it does not.
- **SH8** What cannot be undone for others too (a trip deleted from the cloud) asks twice:
  where from, then who loses it, with a box to tick before the red button works. Never its
  title written again: a symbol or an apostrophe could not be. The account asks for its
  handle, plain letters.

## The small menu

A small menu opens by what was tapped, for a choice with two or three ways to take it
(for me or for the group, done or not): no sheet over the page for that. One for all
(`js/ui/menu.js`), seen in its states in `tools/gallery/`.

- **SM1** By what opened it: under it, its right edge with it; above it when there is no
  room under it; with none on either side, as low as the screen takes it whole. Always inside
  the screen, 8 px from its edges, scrolling when taller than it; it floats, never cut by
  what scrolls.
- **SM2** At most 232 px wide, at least 160: on a phone it never covers the day.
- **SM3** On top, the name of what is chosen (an option, a plan) or what a tick says, muted, in two
  lines at most: a longer one ends with "…". The ⋯ of a stop, a day, a night has none: it sits
  beside its name; a screen reader hears it.
- **SM4** A line is what it does in a few words, on one line; under it, small, who it
  reaches ("ugo, ana +3"), with no brackets; at its right, the mark it leaves (✓, ○). What
  takes away for good is the last, red, a line between it and the rest; it is only there, not
  in the form too (an expense has no ⋯: there it is in its form, EX4).
- **SM5** A line picked closes it and is done (with Undo where it takes something away);
  a tap outside, Escape or a scroll of the page close it with nothing done.
- **SM6** The focus goes to its first line and back to what opened it; arrows move
  between lines; a screen reader hears a menu with its name.
- **SM5′** The tap that closes it does only that: on what opened it, it does not open it
  again; on the page, it presses nothing under the finger.
- **SM7** An opened stop shows one ⋯ under its circle, in its column (their touch areas
  apart); closed, nothing more. Its menu: Show on the map (a stop with a position) · Edit · Skip (on a trip shared with others that I
  may change: Skip, only me · Skipped by the group; skipped: Restore, or Not skipped by me ·
  Not skipped by the group, with Undo) · Add an alternative · Copy to… · About this stop · Delete stop, apart,
  red, asking first. Read only:
  Show on the map and About only.
- **SM8** About this stop, in a dialog in the middle (as a question), × or a tap outside
  closes it: added and last changed (who, when, what, and how it was: "time, was 10:00", "moved
  from Fri 14"), done or skipped (by me, or with
  the group: who, when), where its position came from, its cost, and on a shared trip who
  it is shared with: a list that opens, scrolling inside itself when long. A line with
  nothing known is not there.
- **SM9** The day's ⋯ at the right of its title: Edit the day · Add an alternative day · Move the day · Find positions
  (how many, when some stops have none) · Descriptions
  in full (short) · About this day · Delete day, apart, red (DY5). The row of these at the end of the day went; its room
  stays, empty.
- **SM10** About this day, the same dialog: its stops, done and skipped; done together;
  the alternatives and the option each goes to; who goes elsewhere; the weather (who made
  the forecast and when, when it reached the phone, the full forecast on yr.no) and the
  daylight; created and last changed (of its stops, which). Nothing about who the trip is with: it says it
  elsewhere.
- **T8** "Choose" on an alternative or a plan of a trip shared with others that I may
  change: the small menu at its side, its name on top ("Lunch: Tasca B"), Only for me · For
  the group (who it reaches under it); a tap outside cancels. For the group: a new
  version, said with Undo. A trip of mine only: chosen at once; read only or locked:
  only for me at once.
- **SM11** About has its own sign, a card with lines; ⓘ stays the trip's info and the
  signals'. One sign, one meaning.
- **SM12** Light on the phone and on the service (`js/screens/past.js`, `js/context/story.js`): the
  versions are not read one by one but closed in on (a dozen at most, of hundreds); who made them is
  asked once per change of the trip, its people every five minutes; what was found is kept while the
  app is open. A change undone since is no change; of two versions joined, who changed the stop is
  said, not who joined them. What the phone knows shows at once, the rest as it comes; offline,
  what it can.

## Cards and ticks

A stop, an option and a group are cards; the circle by a stop is its tick. One of each for
the whole app (`js/ui/card.js`, `js/ui/tick.js`), seen and measured in `tools/gallery/`.

- **CD1** Three columns: the rail (its number, an option's circle), the body (time, name,
  what it says), the side (its tick; opened, its ⋯ under it, SM7).
- **CD2** Keyed by the stop's or group's key: a page drawn again keeps the same card (its
  focus, its motion), and its ids come from that key.
- **CD3** A motion of a card still going is replaced by the next, never added to.
- **TK1** 24 px, in one column with the others, whatever it shows; its touch area 44.
- **TK2** Empty; ✓ done by me; ✓✓ done with the group, inside the same circle; a dash when
  skipped.
- **TK3** Disabled on a plan only looked at (G3); a ticked stop of a shared trip opens its
  small menu (T3).
- **TK4** Said to a screen reader as what it does and whose ("Done with the group: Tasca,
  by ugo").

## Trips

The list of trips (`#trips`): the open one first, larger; the others grouped by when.

- **TR1** A trip's card, one action: a tap opens the trip, on today if it is under way.
  ⋯ is its only other control: the trip's sheet.
- **TR2** Its state in signals, one fact each, only when there is something to know: not
  synced, changes not in a file (a trip only on this phone), shared with you, published,
  locked, only on this phone (CL2). The version and where it is kept are in its sheet.
- **TR3** The trip's sheet: where it is and its version under the title; what can be
  done, a row each with its value (History · 14 versions); Save the file asks, when there
  is something to choose, with a box each, nothing ticked at first: my private expenses,
  its history (every version this phone has, for another phone without an account);
  Delete apart, last, asking.
- **TR4** Grouped by when (under way, coming, past by year, of others); sorted and found
  when there are many.
- **TR5** Adding: "Load a file" the main action, Paste beside it (anything: a trip,
  an assistant's changes, a place); "Plan it with your AI" a row that opens its sheet (a
  new trip, or a change to the open one: the sheet keeps its height between them; Clear
  beside the field, only with something in it), Welcome's main action (WL2). The same
  words everywhere. Nothing floats on Trips, Info or You.

## Accessibility

Part of every component, checked where it can be.

- **A1 Semantic HTML first.** A button is a `<button>`; a link (`<a href>`) only goes
  somewhere; lists are lists; headings in order (the page, the day, the stops);
  landmarks (`header`, `nav`, `main`).
- **A2 Every control has a name** a screen reader says, in the interface's language:
  its text, or `aria-label` from `js/context/i18n.js`. An icon alone always has one.
- **A3 States are said, not only shown**: `aria-pressed` (the circle, a view),
  `aria-expanded` with `aria-controls` (what opens in place), `aria-current` (the day),
  `aria-checked` (an option), `aria-disabled` with the reason a tap gives.
- **A4 Focus is visible** and follows the order on screen; a sheet keeps the focus inside
  and gives it back when it closes.
- **A5 Targets of at least 44 × 44** (`--touch`), even when the sign drawn is smaller.
- **A6 Live regions**: a passing message is a `status`, an error of the app an `alert`.
- **A7 Text grows**: sizes in `rem`, no fixed heights that cut text; at twice the size
  rows wrap, they do not overlap.
- **A8 Colour is never alone**: a level has its icon and its word; a state its shape.
- **A9 Contrast** (tokens): 4.5:1 for text, 3:1 for controls and lines, 7:1 for a stop's
  time and name.
- **A10 Language**: the page's `lang` follows the interface; a local name carries its
  own.
- **A12 Zoom**: the app does not zoom with two fingers, the map does; text grows with
  the phone's own text size (sizes in rem). A day with one stop draws no line.
- **A11 iPhone**: what is typed is at least 16 points (`--fs-field`: Safari zooms into a
  smaller field); what sticks to the top is placed from where the bar ends, under the
  notch (`env(safe-area-inset-top)`); a colour mixed with `color-mix()` has a plain one
  before it, for Safari before 16.2. A column that holds text is `minmax(0, 1fr)`, never `auto`, and
  its children may shrink (`min-width: 0`): Safari sizes an auto column by the full
  length of a text kept on one line. The e2e fails if a page is wider than the screen.
