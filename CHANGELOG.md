# Changelog

Versions follow [Semantic Versioning](https://semver.org/). The trip file format has
its own version: `travel-in-my-pocket/2` since 3.0. Files in `travel-in-my-pocket/1`
(1.0 to 2.4) still load: the app converts them.

## Unreleased

- **A stop is carried with a finger to another hour of its day.** Held for half a second it comes off; where it would go the list makes room and says the hour, halfway between the stops around it. Let go,
  the window of its time opens with that hour and what it would mean, to set or to change. With Undo. Near the top and the end of the screen the page goes by itself.
- **Held still over another stop, it becomes an alternative to it.** A group of alternatives is carried whole, each as far from the others as it was.
- Holding a stop's name or its number no longer opens the map: a tap on the number does, and "Show on the map" in its menu.
- A stop put among others at the same hour stays where it was put.

## 5.14.0

- **An offline map**: without a connection a day's stops have water, green, the main streets, the rails and the quarters' names under them, one place at a time. It is made by itself while there is
  a connection, for the trip that is open, and kept on the phone, compressed, 3 to 40 KB a place; another trip opened, it goes. The arrow on your circle says it is on its way, and a day it has not
  reached says so. Stops changed without a connection keep the map of before, which says so too, until there is one. Moved with a finger and made larger with two (or two taps), as the map: from near, the small streets within half a km of each stop. Its pins are tapped, and it is pulled and
  shut as the map.
- **Without a connection the map works again**: the day's sketch opened out of sight on a page scrolled down, and shutting it blocked the map until the app was opened again. A phone that says it is
  connected and has nothing (a hotel's Wi-Fi, no data abroad) had no map at all: it gets the offline one within three seconds, and the other as soon as it can be had.
- **The places of a day's map have their city's name**, as in the list: it was the name of the first stop there. Of two in the same city (an airport, a place out of town) the smaller keeps
  its stop's.
- **The time of an opened stop is a button**: it changes the time without opening the form, and the stop goes where its hour is. With Undo.
- **The window of the time**: the day is a bar, to tap or to drag a finger along, with the stops and their numbers. Under it the stop before and the one after, how far and how long from them, and
  what does not add up: no time to get there, another stop at that hour, closed that day, booked at another hour, in the dark.
- **A stop already there can become an alternative to another**: in the window of its time, a tap on the one before or after. At the same hour or at another one.
- **An option can leave its alternatives**: "Remove from alternatives", in its menu. With Undo; with one left there is no group.
- **The rows of a window stay where they are when one is opened**: the one opened before no longer closes in sight, moving the others. It closes when it is above, out of sight. What opens is brought
  up until it is all read, and no empty room is left at the end.
- **A description or a note holds 2,000 characters**, about a page: near the end the form counts them, past it says how many there are and does not save until it is shorter. Nothing is cut; one that
  was longer already stays, and may get shorter. A trip file with longer ones still loads, with a warning. A trip too big for the cloud says so in the app's language.

## 5.13.3

- A text being written stays above the buttons of its window: on an iPhone a new line went under them.
- **A description or a note grows up to eight lines**, no longer to half the screen. Longer, a thumb at its side says that it scrolls, and where one is.
- On an iPhone, the page was still seen between a window and the keyboard: while one writes it is of the window's colour, with nothing on it.

## 5.13.2

- **A description or a note grows as it is written**, up to half the screen, then scrolls. It had a corner to pull, which an iPhone does not show.
- On an iPhone, the page was seen going by in a hair between the bar of days and the row of the map, and under a window lifted by the keyboard.

## 5.13.1

- The ⋯ of a stop, of a day and of a night opens without a title: it was the name beside it.
- **The windows are all as tall, on a phone**: up to the bar of days, which stays in sight. Opening a row no longer makes one grow: it stayed
  tall and half empty once the row was closed.
- **The title of a window and its × stay at the top** while it scrolls, as its buttons do at the bottom.

## 5.13.0

The day
- **The line follows where you go, no longer what the day is called**: a day called Sintra with a plan in Cascais goes to Cascais and back,
  half a day out nobody wrote down shows, and so does a dinner chosen in another city. Nothing to fill in: it is worked out from the
  positions and the addresses the trip already has, for a village as for a metropolis, and without positions too.
- **A place is found the same from the stop and from the day's "Find"**: by its name, around the trip, then in the day's city, then anywhere. "Find"
  put the day's city in the name, and a village elsewhere came back as something else. A name with a word missing, "San Pietro" for "Borgo San
  Pietro", comes after the right one, to be checked.
- **Where a city is, say all the stops of the trip with its name**: one stop put elsewhere, on a day called Porto, does not move Porto on the
  other days. A flight is of the nearest city only within 100 km.
- **An address says its town, country by country**: "00184 Roma RM" is Roma, "Kamakura, Kanagawa 248-0016" is Kamakura, "東京都墨田区押上1丁目"
  is 東京. Every country of Europe and of East Asia, some of the others; one more is a line and an address.
- **A place found by the search keeps an address with its town**: "00184 Roma, Italia", no longer OpenStreetMap's whole line with the district and
  the region. Lines saved before are recognised: they say where a stop is only when the map agrees.
- An address and a position that disagree: the position wins. A stop put on the map far from the day's city no longer gets that city in its address.
- **A stop nobody can get to in time says so**: 9,000 km in an hour is a mistake, in the time or in the position, and the stop has Edit beside it.
  Each time is on its own country's clock, so a flight that lands before it left is right. The day's line does not follow a stop that is the
  mistake. Where there is little time, 25 km in 20 minutes or a dinner in town 15 minutes after landing, the stop says that too.
- One city written in two languages ("Lisbona", "Lisboa") is no move, nor is the airport you land at. A place nothing names says how far it is.
- A city no day is named after has a colour of its own, no longer the first city's.
- **The weather warns for the place a stop is in**, no longer only for its city: a walk in Sintra on a day in Lisbon.
- **Today's next stop, when it is in the evening and not at an hour**: it is next as long as the evening lasts. It was behind after half an hour,
  and the night came next. How long until it is said only to an hour, "in 4 h 59 min"; with every stop behind, the last one stays, not the first.
- **Delete is in the ⋯ of the stop and of the day**, last, in red, and asks first. It was at the end of their forms, and is no longer there.
- **Options still to choose stay put**: looking at one, at another, then Close moves nothing on the screen. The group's title went from two
  lines to one and back, and pushed the options down. The option chosen stays where it was, too.
- A small menu taller than the room above and below it is whole on the screen, its last line too.

## 5.12.0

The day
- **The day is a line, as on a metro map**: it starts at the city you wake up in, changes colour where the day goes to
  another, and ends where you sleep: a card like a stop's, with its note, its address, Google Maps and Directions. After a day out, the next one starts where you slept, no longer where
  you had been ("Lisboa → Porto", not "Sintra → Porto").
- **Weather for each city of the day**, beside its name: a walk in Porto is warned by Porto's rain, no longer by the
  forecast of the morning's city. Sunrise is where you wake up, sunset where you are when the sun sets.
- **The hours of light are always in the row of the map**, in place of "Day 1 of 4".
- **What needs you is over the stops**, tinted: a closure, a booking, the weather, a choice to make. What is only to know,
  positions missing and notes, is under them, after the day's cost.
- **Five colours for what you do**, in the list, on the map and in the costs, the same at any hour: see, eat, be outdoors,
  buy, sleep; grey without a kind. Beside the time, the sign of the kind in the same colour; how you get there in grey. The
  same signs in the form, in the costs and on the map.
- **A lighter bar**: under the days one line, each city its colour and its name, a day that moves both; the month beside the
  first day of a new one, nothing written sideways; a smaller title. The days stay where you scrolled them.
- **A closed stop says all it has to say**, in a few words, no longer the first and "+1", which is for alternatives only; a
  booking said by its label too is said once.
- A group still to choose keeps "To choose" beside its name, its options and prices under it.
- Directions to an option of a group start from the stop before it, no longer from the hotel.
- The plans' buttons are as tall as a finger.

Info
- **On about a screen, however much there is**: tiles with where you sleep, the numbers to call, each a button, and what is said in
  a few words; the other arguments two by two, their texts whole in a sheet.
- **Its sign is the pocket of the logo**: buttoned on the days, open on Info with the map, the ticket and the passport out of it.
- Where you sleep says how many nights, and has its address with Google Maps beside it. The same hotel at the start and at the end of a
  trip is two stays, no longer one as long as the trip.

## 5.11.0

History
- **The history says what was done, and where**: a stop with its day (a copy and its original have one name), and from what
  to what: "Dinner in Cacilhas · 15 May · time: 18:30 → 18:49". What changed has the whole width of the row.
- **Private expenses are in the history too**, for you only: a row each with a lock, when it was written, and whether a
  linked chat did. They are in no version still, and Restore leaves them alone. Those of before do not say when.
  "Now" is on the first row, whichever it is.

The day
- **Alternatives**: "Choose" stands beside the time and the name of an option, and no longer over its words. A group still
  to choose has a circle for each option only, no longer one of its own.
- **Positions found on a day away**: what is in the day's city comes ticked, though the only other stop with a position is
  the train back; and how far is from the nearest stop, no longer from the middle of them.
- **"Stops without a position" is said again**: looking for one stop's and leaving it as it was silenced the whole day,
  its other plan too. Only the stops left out are no longer asked for; the day's ⋯ looks for them all again.
- **A page that cannot be drawn stops nothing else**: it says so in its own place, with the day's stops in plain words,
  and the other pages, sync and updates go on. Before, the page of another day stayed there, and the app opened on it
  looked for no update.

AI assistants
- **The same answer of an AI pasted twice counts once for private expenses too**: with only those in it, each was added
  again. It says so, with "Apply again".
- **Characters nobody sees no longer enter a trip** (from a web page, a place's name, an AI's answer), and a name is one
  line. What is seen stays as written: emoji, flags, the variants of a character.
- **The outline copied for an AI is safe to give**, whoever wrote in the trip: a name of more lines can no longer
  pass for other stops, or for words of the app.

## 5.10.0

Two changes at once
- **When two people change the same thing in two ways, the later change stays, and whoever comes second
  is asked**: the time, name, address, cost, booking, tag or note of a stop; a day's title, city or night;
  an expense; a stop moved to two days, or removed by one and changed by the other. "Keep mine" or "Use the
  other", with Undo; closed, everything stays as it is. Everything else is joined without a word, as
  before. Until now one of the two won by chance, and nobody was told.
- **A stop changed into another place is that place, whole**: it no longer keeps the booking or the position
  of the one before, when somebody else had changed those.
- **A cost keeps its currency**: 25 € and 3,500 ¥ put on the same stop no longer become 25 ¥.
- **The same answer of an AI pasted twice counts once**, and says so, with "Apply again". Before, the stops
  it adds came twice.
- **The history tells what each one did, in its order**: a row for each change, with who made it. Of two changes
  made at once it could say "No change to the stops", or "Made from a version of another phone", and put one of
  the two at the bottom.

Stops
- **The stop's form uses its whole width**: kind, how you get there, booking and closing days are equal tiles, kinds with
  their colour on the map; none left alone on a row, in any language. The one chosen goes with another tap.
- **On foot**, among the ways to get to a stop: in its form, in the list, and for an AI (`"travel": "walk"`). On the
  map the line between two stops says it already.
- How you get to a stop, or its type, written with a word the app does not know: the form shows that word, no longer
  `travel_` and the word.

AI assistants
- An answer with a day written wrong (its stops not a list) is refused with what is wrong, no longer with an error
  of the program.

## 5.9.1

- **A change made while the trip syncs is no longer lost**: saved again before the first change had gone,
  or while somebody else's was coming, the second one disappeared from the phone and from the cloud. Now the
  two are joined.
- **A form saved after somebody else changed the same stop** (or day, or expense) writes only what was
  changed in it: before, it put everything back as it was when the form opened.
- A trip removed from the phone, or taken off the cloud, while it syncs no longer comes back.

## 5.9.0

Trips and the account
- **In the cloud, or only on this phone**: with an account, each trip has a switch in its ⋯. An account
  holds a number of trips (five, on tascavia.com), of up to 1,000 stops each; a new one goes up by itself
  while there is place, then stays on the phone and says so, with **Replace** to choose which one makes
  room. Taking a trip off the cloud asks first only when somebody loses it, and can be undone. **Trips in
  the cloud**, on You, has them all. Whoever has more than the number keeps them.
- **Invite to Tascavia**, on You: a link for one person each, that opens the sign-up with its code
  written; how many are left, those waiting, those used.
- **Lighter trips**: the versions the account kept as whole trips can be made to take less room, from a
  card on Trips; nothing is lost, and it can stop half way.
- A trip kept with the account is said to be "in the cloud", no longer "on your account"; one with a
  public page is "Published", no longer "With the link".
- Signing out and exporting your data ask first. The values on You no longer vanish while they are asked
  again.
- "A phone joined your account" is asked until it is answered: closing the app over it no longer loses
  the question.

Stops
- **The time on one line**, as the days above it: the time first, that opens the wheels, then the parts of
  the day, one tap each. No more choice of which of the two before.
- The button beside the name (Search, I'm here) is level with the field.

For who runs a service
- The contract gains the account's limits, the invites and the lighter versions (`js/context/share-api.js`):
  a refusal says which limit was reached. With a service that has none of it, the app works as before.

## 5.8.0

Stops
- **A link for each stop**: one web page, pasted in the form or added by an AI assistant: where to
  book, the booking, a page to keep. While the booking is to make, the warning and "To know today"
  have **Book**; otherwise the opened stop has a row with the site's name and **Open**. A published
  trip leaves out the links of what is booked, unless you keep them.
- **Copy to…**, in the ⋯ of a stop: the same stop on another day too, on its own or as an
  alternative to one of that day's stops, or in one of its plans. What was booked is still to book
  there.
- **The time is chosen in a window of its own**: two wheels, minutes by five or by one, and the day
  as a line that shows between which stops the time falls, or that one is there already. Cancel
  leaves it as it was. It takes the place of the two lists.
- TheFork's search is no longer added to every place to eat in Europe. Tabelog, Naver and Yelp stay
  where the stop has no link of its own.

Days
- **An alternative for a whole day**, by hand: from the day's ⋯, or "+" beside the plans it has. It
  starts from a copy of the day, from another day's stops or from nothing; the day goes on as it was
  until you choose it. The day's form takes a plan away.
- Days are called as in the row at the top, by weekday and date, wherever one is chosen or said:
  "Copy to Sat 15", no longer "day 2".

The map
- A tap on a stop's number shows it on the day's map, and so does **Show on the map** in its ⋯. The
  stop stays where it is on the screen while the map opens. The one chosen stays marked when its
  description is opened.
- A stop's **Map** button is now called **Google Maps**, where it goes. It opens the place, with its
  reviews and hours, by its name and address together, instead of its street number.

The app
- The costs open: in Info, a day or a kind of place shows what its sum is made of.
- **About this stop** and **About this day** read a dozen versions at most instead of up to sixty,
  and ask the service for nothing twice. They say how a stop was before its last change, which stops
  of the day changed and, where two versions were joined, who made the change.
- After a save, a short message says what was done and goes at the first touch, or by itself. It no
  longer offers to save the file; the trip's card in Trips still says when its changes are neither in
  a file nor on your account.

The README is shorter, with one picture; linking an AI and publishing a copy have pages of their own
(`docs/your-ai.md`, `docs/your-own-copy.md`).

AI assistants and the trip file
- An assistant is asked for the full address of every place (street, number, postal code, town), and
  for a position only when it looked it up or is sure of it: the app finds the position from the
  address.
- In the trip file: `links`, a list of `{"url"}` on a stop (docs/trip-format.md). Apps before this
  one keep it and do not show it.

## 5.7.0

Places
- **I'm here**: on a new stop with nothing written, the app offers your position and the places
  around, the likeliest first, with how many metres away. Names in other alphabets come in
  English, with the one on the sign.
- Addresses are found with the official service of their country: Japan, France, Belgium, the
  Netherlands, Switzerland, Norway, Czechia, Poland, Spain, Estonia, the United Kingdom (by
  postal code) and Vienna; elsewhere with Photon and Nominatim. With a Google key, Google
  first, as before. When only the street or the block is found, it says "About here".
- A Google Maps link pasted stays in the field: its place is offered under it, as the places of
  a search are, and is taken with its box or by saving. Not found: "On the map" puts it by
  hand. Search with the same link again searches again.
- "My position" on the map waits for the phone's good position instead of its first, rough one.
- A country or a region is added with one file (`docs/address-services.md`).

Trips and the account
- A trip added to the account elsewhere, whose arrival was cut short, never came to this phone:
  it comes at the next check, within 20 seconds.
- Trips says when trips of the account were taken off this phone, with "Bring back".
- A trip deleted from the account and added again is linked again to the copy on this phone.
- Deleting a trip from the account asks for a box to be ticked, and says who loses it; its title
  is no longer written again (with an emoji or a curly apostrophe it could not be matched).
- **Your AI**: the steps for Gemini; ChatGPT and Gemini are linked from a browser, not from their
  apps.
- A day added by an assistant with a stop copied from another day: the original stop keeps its
  ticks.

The app
- A message with a button (Undo, Update) can be touched over an open sheet.
- A new version is offered once the sheet open is closed. On You the version is in a box: "Check
  for updates", or "New version ready" with Update.
- Code: versions, joins, changes, the personal set and the sync no longer know the trip's format
  (`js/context/`); unused code removed.

## 5.6.0

- A tap on a day redraws only what changed: the cards stay in place, with their motion and
  focus.
- The day's line reaches every sign, and follows a group of alternatives as it opens and
  closes.
- An opened stop closes with a tap on its description, alternatives included.
- An opened stop's tick stays in line with the others.
- A stop's name no longer flashes when tapped.
- No empty space under a day's last row (kept only today, for the next stop's bar).
- One line under the top bar while a day scrolls.
- Code: the main file split into screen modules (`js/screens/`); the card, the tick and the
  short message are UI components (`js/ui/`), checked in the component gallery.

## 5.5.0

- **Done by me, done with the group**: a tick is yours (✓), on any trip, at once. On a trip
  shared with others, a tap on it opens a small menu beside it: **Done with the group**
  makes it ✓✓ on the phones of the group, in the same circle. On ✓✓: **Not done by me**
  (only your circle empties) or **Not done by the group** (gone for everyone, yours stays;
  with Undo). Replaces "Ticks for everyone", which made all of your ticks the group's or
  none. What the group did before you updated comes as you open the trip.
- **Skip the same way**: **Skip, only me** or **Skipped by the group**, taken back with Undo.
- **Choose with the small menu**: "Choose" on an alternative or a plan of a shared trip
  opens the small menu beside it, **Only for me** · **For the group** (who it reaches under
  it), instead of a question over the page; for the group, with Undo.
- **Receive from the group**, in the trip's sheet, ticked to start: off, what the others
  do with the group does not reach your phone; on again, it comes.
- **One ⋯ for a stop**: an opened stop has, under its circle, one ⋯ for Edit, Skip, Add an
  alternative and **About this stop**; the row of words went.
- **About this stop**, in a dialog in the middle of the screen: who added it and when, the
  last change, who did it with the group, where its position came from, its cost, and who
  the trip is shared with, in a list that opens.
- **One ⋯ for the day**, by its title: Edit the day, Move the day, descriptions in full,
  and **About this day**: its stops done and skipped, what was done together, the
  alternatives and who goes elsewhere, the weather (when it was made, and the full forecast
  on yr.no), the hours of daylight, who created it and the last change.
- **A group closing at the end of the day stays where it is**, also near the bottom.
- **Under it**: a small menu for the whole app, checked in a gallery of the app's pieces in
  Chrome and in Safari's engine; each module in its layer's folder (`js/context/`,
  `js/program/`, `js/trip/`, `js/ui/`, `js/screens/`), the layer check reading the folder;
  the marks out of the app's main file.

## 5.4.0

- **Your trips, from a small pile**: before the trip's title, at the far left, a small pile
  of trips says where your trips are (the two arrows after the title went). Trips has no
  title nor sync line any more: each card says what it has of its own (to send, new
  changes, or how long since it last agreed when it is old).
- **You, tidier**: Synced and Sync now inside the account's box, under who you are, and
  only there; no "You" title (the box says whose it is).
- **Share opens still**: who has the trip shows at once, as last seen, then comes up to date
  in place; the first time, their room waits for them, quietly pulsing.
- **Nothing shows through the map while you drag it**: with the list scrolled a little,
  the day's title showed through the map for a few pixels as it opened or closed; the map's
  box stays opaque, only the map in it fades.
- **An update is whole, or waits**: the app keeps a new version only once every file is that
  version's very file (checked against the sums made when it is published); a copy of the
  site caught half published (the new script with the old styles: a giant icon in the bar)
  is asked again, else the version of before stays until the next try.
- **A phone added to your account is asked about even when a sheet was open**: the question
  waits for the next check (every 20 seconds) instead of the next start.
- **Drawn without rebuilding**: You is the first page the app updates by changing only what
  differs, faster and without losing your place.

## 5.3.0

- **Read only is read only**: a trip shared with you read only is to look at; nothing on
  it changes or ticks (before, changes stayed on that phone only, lost with it). To do
  anything with it, **Make a copy**: a trip of your own, on your account, with your ticks,
  choices and private expenses; its owner's next changes do not come into it.
- **Nothing lost**: a trip read only you had changed on this phone becomes, at the first
  sync, a copy with your changes, said once; the original goes back to its owner's version.
- **Who may change it, at any time**: in the Share sheet, under each person, "Can change"
  or "Read only", changed at once, with Undo; no new invite (Tascavia's service 1.24).
- **A change of what you may do shows by itself**: made read only, or able to change a
  trip, or the trip locked or unlocked by its owner, the page changes at the next check (a
  few seconds), without going elsewhere first.
- **Back where you were**: a sheet opened from a trip's sheet (Share, History, Lock,
  Delete…) and closed with ×, Cancel or a tap outside brings the trip's sheet back.
- **A group of alternatives stays where it is as it closes**: its top keeps its place on the
  screen, also when closing takes it back to the place of the option chosen (after looking
  at one at another time, it went down out of sight).
- **Looking at an option changes no height**: "✓ Chosen" and "Only you" are on the option's
  time line, and "Choose" fits its name's line; the group no longer grew by a line as you
  looked from one option to another.
- **The rows of You stay still as they open and close**: a part folding kept its content at
  its top (a grid spread its rows over the old height: the row tapped jumped down, then up).

## 5.2.5

- **What you look at stays where it is**: looking at an alternative, or choosing it, keeps it
  at its place on the screen with the focus on it, while its group changes around it.
  Looking at an option no longer unfolds it: a tap on it does, like any stop.
- **An open sheet never gets shorter**: closing a row of a form (a note, where you sleep)
  leaves its room empty at the end, so nothing moves, even with the form scrolled.
- **Who goes where, right while you look**: whoever follows the group stays at the group's
  option while you look at another one (they showed at the one looked at). "ugo is going"
  instead of "Chosen by ugo".

## 5.2.4

- **Dragging the map is smooth on a phone in Low Power Mode**: while the map opens, closes or
  follows the finger, the list is moved as it is, not laid out again at every frame; the page
  takes its new shape once, as the map stops, with nothing seen moving. The same look as
  before.
- **Everything that opens in place moves the same way**: the rows of You, a cost shown in
  your own currency, the other phone's steps for the Home Screen now open and close in one
  motion like a stop does; What the trip costs closes like it opens; a version in the history
  and the small map of a position found fade in like a sheet's rows.
- **A sheet's Cancel and Save stay still** when one of its rows opens or closes: they were
  pushed off the bottom of the screen for a moment (Where you sleep, Notes).

## 5.2.3

- **The map's dash, one for the whole drawer**: the dash under "Map" now goes down with the
  map as it opens and lies on its lower edge, and comes back up with it as it closes. Before,
  one dash vanished and another appeared a little higher and narrower: a small hop at the end
  of every opening and closing.
- **"Map" and "List" change as the map starts to move**, fading in; before, "Map" came back
  only once the map had closed, a beat late.
- **The rows of a form open and close smoothly**, on iPhones and on Android: the day's notes,
  plans and where you sleep, the stop's parts, passkeys and devices. The sheet no longer
  changes height at every frame (that stuttered): it takes its new shape at once and glides
  to it, and the row fades in. Lighter on every phone.
- **One sign for every fold**: a form's rows have the chevron of the history and of the costs,
  turned over when open (before: "+", "›" and "−").
- **The list no longer hops when the map has closed**: the drawer, nearly shut, still kept
  the page's gap under it, and gave it back at once as it left; now the gap closes with it.
  The same at the start of opening.

## 5.2.2

- **The map is drawn as little as possible**: the day's pins and lines are drawn again only
  when what they show changed; a change that does not touch the map (a description, a new
  version from a sync, a stop opened, the page drawn again) leaves it as it is, and a tick
  changes only its dashes. Before, every one of them drew the pins and lines again, and the
  OpenStreetMap map was resized each time. Lighter on the phone, and with Google Maps the
  pins and lines are set only when needed. Counted in the tests.

## 5.2.1

From the first tries of 5.2.0 on an iPhone.

- **Light motion on every phone**: an iPhone in Low Power Mode draws 30 frames a second,
  and motions stuttered. The app notices it while something moves and makes its motions
  light: what opens in place fades in, a page, a sheet and a message only fade. Back at full
  speed, the full motions return. Nothing to set; with Reduce motion nothing moves, as before.
- **More things open in one motion**, the same way as a stop: the day's line (its notes), a
  group of alternatives, the rows of a form (the one closing and the one opening together).
- **No keyboard on its own**: "Add a stop" and a new expense open on a phone with nothing
  typed in, so the form is seen whole; the keyboard comes with the field you tap. With a
  mouse, the name is ready to type as before.
- **Search marks every word you typed** ("pr gyoz": both "Pr" in Pranzo and "Gyoz" in
  Gyoza), and a mark no longer splits its word ("Pr anzo").
- **The last stop of the day, done, keeps its circle**: it lost its outline.
- **"Choose" in its place**: on the option you are looking at, "Choose" stands at the end
  of its name's line, on its own, no longer squeezed among the name's marks; who chose an
  option is said once, under its name ("Chosen by ugo"), without the circles beside it.

## 5.2.0

- **Changes arrive by themselves**: with the app open, every 20 seconds (and at once when you
  come back to it) Tascavia asks the account whether anything arrived: a few bytes when
  nothing did. A change on the trip you have open, from another of your phones, a person
  you share it with or your AI, comes within about 20 seconds, without pressing Sync. In
  the background it asks nothing.
- **Only the trip you have open is fetched**: another trip with something new says so on
  its card ("New changes") and is fetched when you open it, so a trip under way is never
  changed behind you. Your own changes always go at once.
- **You see which way it goes**: green and still when in step; an arrow on the circle while
  it syncs, ↑ sending your changes, ↓ receiving; "«Trip» updated" when the open trip
  changed. The time of the last sync is said once, at the top of Trips; a card speaks only
  of its own ("To send", "New changes", "Updated 3 days ago").
- **Faster**: after a change only the trips with something to send go, four at a time;
  before, every trip, one after the other.
- **The days are a calendar**: the bar of days says the weekday and the calendar's day
  (Sat 15), the month where it changes; the day's heading no longer repeats it.
- **One row under the days, and the map in it**: on a day, a thin row that stays put while
  you scroll: "Day 2 of 5", "Map" (or "List" while the map is open) and what is done ("✓ 2/6",
  of what you are looking at).
  The map is a drawer under it: a tap opens it, and always closes it, gliding; pull the row
  down, or the lip under the map, and the map follows your finger both ways, pushing the
  heading and the list (the stop you were reading kept at its line). Let go and it glides to
  the next of three sizes, the same on every day. The lip is never on the map, so its pins,
  chips and credits keep their taps. No more List | Map at the end of the bar.
- **The whole day again, in one tap**: a button at the top left of the map frames the
  day again, next to your position at the top right.
- **One map, drawn once**: another day, plan or trip with the map open changes only its
  pins and lines, at once, framed in the part that shows; far away, a jump, not a flight.
  A change to the same day (a sync, an edit, a skip) keeps the view. Before, every one of
  these made a whole new map: lighter now on the phone, and with Google Maps one map load
  per visit instead of one per day or change.
- **Look before you choose**: a tap on another plan of the day, or on an option's circle,
  shows the day with it (the stops, the numbers, the line on the map, what is done) on this
  phone only: nothing is saved or sent. "Choose" makes it the day's, asking on a shared trip
  whether only for you or for everyone; another day, and it is back as chosen. Looking at a
  plan no longer tells the group you go with it. The option in the day has the stop's
  number in its circle, and the number moves to the one you look at. Choosing an option
  only for you now redraws the map's line too.
- **Motion that says what happened**: the map unfolds and folds back, a sheet rises, a stop
  (and what the trip costs, in Info) unfolds and folds in one motion, a tick pops with a
  ring, a message rises. The pages have places: Trips comes from above, Info from the left,
  You from the right, and back to the day from the other side; the next day from the
  right, the one before from the left. After the phone's own back gesture, which already
  shows the page coming, nothing slides twice. Short (at most 280 ms) and never in the way. With Reduce motion everything is at
  once, as before.
- **A day's plans can be renamed**: the day's form has their names ("Plans").

## 5.1.0

- **You see at once whether your trips are synced**: with an account, the circle of you at
  the top carries a sign from the moment the app opens: turning while it syncs (or a change
  is on its way), green once synced, amber offline (your changes wait), red when it did not
  work. You and Trips say it in words, with the time: "Synced at 14:52". The time of the
  last sync is kept on the phone, so it shows before the first sync of the day ends.
- **Your AI knows where you have been**: the trip given to an assistant marks the stops you
  ticked as done or skipped, so it can plan what is left: yours, as your phone shows them
  (with Ticks for everyone on, the group's).
- **A group of alternatives can be renamed**: change any of its options, and the "Group"
  field renames the whole choice ("Afternoon" for "Pomeriggio"). A name the day already
  gives another choice is refused.
- **The line of the day is right with alternatives**: behind you, a group's line turns to
  dots like the stops'; a group whose chosen option is at another time than its first is
  shown where the day goes to it, so the numbers stay in order (6, 7, 8, not 6, 9, 7).
- **The map moves under your finger at its bottom too**: between the names of the places
  in a day, a drag moved the list under the map; now it moves the map, and a drag on those
  names or on the map's buttons moves nothing.
- **Joins that lost a change, found by the weekly random test**: a stop moved on one
  phone and given a closing day on the other kept only one of the closing days; a day's
  plan made again on one phone (its plans removed but one, then a plan added) was taken
  for a new plan, and a stop moved into another plan on the other phone went back; a stop
  moved to another day, while the other phone emptied the day it left (or removed that
  day), ended in both days. Now a day removed on one phone goes when nothing is left in it;
  a day both phones keep keeps one stop, never one stop in two places.
- **Two phones that each remove a different line of an Info section, the last ones**: the
  section goes, both removals kept (before, both lines came back). History brings it back.

## 5.0.1

- **Moving says it is done**: at the old address, once the new app is approved, How to move
  says so and what is left there (Create the passkey; the trips come by themselves), instead
  of showing its steps again. The short messages at the bottom are shown over an open sheet
  too: before, an open sheet covered them.
- **Each passkey says if it belongs to an old address**: a passkey works only at the address
  it was made at, so after a move the list said "Android · Chrome" twice. Now one made at
  usetimp.com says "works only at usetimp.com, the old address" (the service learns it when
  the passkey is made, or the next time it signs in).
- The fingerprint of "Add a passkey on this device" is the size of a letter again.

## 5.0.0

- **TIMP is now Tascavia**: *tasca*, the pocket, and *via*, the way. The app is at
  **https://tascavia.com**; at usetimp.com the app says where it went and helps to move,
  as the move of November did (with an account, a phone by code approves the new address;
  each trip only on that phone, saved as a file). usetimp.com works until 31 May 2027. The
  repository is github.com/tascavia/tascavia (the old address redirects).
- **A new icon and a logo**: the same pocket with the trip's things, and on it the way,
  sewn from a rust knot, the needle hanging from its thread; no word on the icon, so it
  reads at every size. The logo adds "tascavia", its i dotted with the rust knot: on the
  Welcome screen, light and dark. TIMP dev is Tascavia dev, with its DEV band.
- **The terms and the privacy policy of 29 November 2026**: the new name and the new
  contacts (privacy@, hello@tascavia.com); nothing else changed. Every account is asked to
  accept them again.
- **A shared link shows today's words**: the address sent in a chat shows the name, "Your AI
  is your travel agent" and the icon (Open Graph), no longer the description of before.
- The trip files keep their format (`travel-in-my-pocket/2`): every file saved before loads
  as it did, and chats that know the format need nothing new.

## 4.19.0

- **Alternatives open like stops**: in a group, each option is a stop of its own: a tap on
  it shows its signals, description, cost, Map, Directions and Edit; only its circle
  chooses it. Who goes there is said under its name.
- **History on a new phone, or at the new address**: the versions this phone has not got
  come from your account, which keeps them all, checked against their ids and kept here
  for next time.
- **Save the file with its history**: Save the file asks once, with a box each, nothing
  ticked at first: my private expenses, its history (every version this phone has, for
  another phone or address without an account). How to move at the old address always
  takes the history. Loaded as any file, each version kept only if it is what its id says
  (`travel-in-my-pocket/history`, docs/trip-format.md).
- **Quick taps on two alternatives**: the circle moves at once, the choices are saved one
  after the other, and of quick taps the last one stays (the second was lost to the first
  still being saved).
- Copying the recovery codes copies them on iPhones too, right after Face ID; every copy in
  the app is one function now.
- A group of alternatives with long names no longer makes the day wider than the screen.
- Italian: "Per tutti: arriva a ugo alla prossima sincronizzazione", with no verb to
  agree with one person or many.

## 4.18.0

- **TIMP moves to usetimp.com**: the app is served there (a Cloudflare Worker of static
  files, from a release tag, when the repository variable `SITE_URL` is set); the copy at
  the old address says so at the top of Trips and Welcome, with How to move: with an
  account, approve the new app from there (a phone by code); each trip only on that phone,
  saved as a file to load at the new address. The old address works until 26 December
  2026. `tools/build.mjs --moved-to`. The README, the guides and `llms.txt` name the new
  address; the privacy policy says who serves the app's files now.
- **The terms and the privacy policy of 27 November 2026** (who serves the app's files; what
  a phone by code keeps): every account is asked to read and accept them again.

## 4.17.0

- **A phone by code**: on a phone without a passkey of your account, Sign in offers "From a
  phone where I'm signed in": a code appears, you approve it on a phone already signed in
  (You → Passkeys and devices → Approve another phone), which shows which phone asks and
  asks for your passkey; then this phone makes its own passkey with one tap. Your other
  phones ask once "A phone joined your account", with Remove it. A code works 10 minutes,
  once. Needs the service with the routes of a phone by code.
- The passkey prompts are one function in `js/share.js` (they were six).

## 4.16.2

- The same as 4.16.1, which was never published: its deploy looked for the app's files
  before GitHub listed them. Uploading and publishing are two jobs again, as in GitHub's
  own workflow.

## 4.16.1

- **The sharing service has a new address**, `https://api.usetimp.com`: the app calls it
  directly (the old one forwards there, so nothing changed for anyone meanwhile).
- Wrangler's local cache is no longer kept in the repository, and is ignored.

## 4.16.0

- **The icon's teal is deeper**, a bottle green close to the app's ink, so it sits with the
  black buttons; the logo is centred in the icon, as much ground above as below.
- **The "Your AI" sheet shows its own help line** under the chats again (a text written
  twice in the strings hid it); a test now refuses a text written twice.
- **The offline copy is never a redirect**: on hosts that answer `index.html` with a
  redirect (Cloudflare's static files) Chrome refused it, and the app did not open a second
  time. GitHub Pages was not touched; now any host works.
- **TIMP dev**, a second app to try changes on before they reach everyone: work goes on
  `develop`, every push there is published as TIMP dev (its own name, an icon with an ink
  DEV band, its own sharing service); `main` gets releases by a pull request, and only a
  tag on `main` publishes the real app. `tools/build.mjs` takes `--name` and `--icons`.

## 4.15.0

- **A new logo, which is the app's icon**: a stitched pocket with the trip's things in it (a
  map, a boarding pass, a passport), "timp" in Inter, the pin over its i. It fills the whole
  icon: no more black frame around a card on the phone. Readable on a Home Screen; Android's
  round masks keep the pocket inside.
- **The brand's colours are tokens** of the design system (teal, the pocket, cream), with a
  Brand section in it; the welcome screen shows the logo.

## 4.14.0

- **Terms of use and privacy policy** for the service, in English and Italian
  (`docs/terms.md`, `docs/privacy.md` and their Italian twins): who is responsible, what is
  kept, why and for how long, who helps and where, your rights.
- **Signing up asks to accept them**: you are 16 or older, you accept the terms of use and
  you have read the privacy policy, both linked. The service keeps the version and the date
  (they are in your data's export).
- **When they change**, and for accounts made before them, TIMP asks once to read and
  accept them; links to both at the end of You.
- Needs the service 1.14.0.

## 4.13.0 · the first milestone

**Your AI is your travel agent.** With this release TIMP is what it set out to be: a chat
plans the trip, TIMP keeps it in your pocket, and a chat linked to your account changes it
while you travel. What this release adds to make that whole:

- **Your AI, linked**: the instructions TIMP gives a linked chat now say which tool takes
  the trip or the changes, never "paste it" (that is for chats without an account).
- **llms.txt, rewritten for chats**: what to do and what to hand over first, then the
  format, then only the advice the format does not give, the format of changes where it
  says how to update a trip, and a complete example. A third shorter, nothing said twice.
- **One set of words**: "Plan it with your AI", "Load a file", "Paste trip" on Welcome and
  Trips alike, and in every guide.
- **The README and its pictures**, new: what TIMP is in two lines, the first screen as an
  iPhone sees it, the forms, moving a day, the costs.
- **The guides** follow the app as it is now: adding a stop, the day's own actions,
  moving days, Your AI.

## 4.12.0

- **Your AI**: "Linked chats" is now **Your AI**, first among the account's rows, saying which
  chats are linked. Its sheet lists them, a row each (opened: what it can do, since when,
  Unlink); with none, it shows how to link one for your app only (Claude, ChatGPT or
  another), the address to copy and what to ask it.
- **Passkeys and devices** as three rows with their value: passkeys, recovery codes left,
  devices signed in; opened in place; actions as text buttons.
- **The trip's costs, shorter**: day by day, by kind of place and the expenses are lists, a
  row each; the trip's expenses and your own are one list by date, the lock on yours, with
  "+ Add an expense" as its last row.
- **Closed, the costs no longer say "≈ $0"** while the rates are on their way: "…" until
  they come.

## 4.11.0

- **Welcome, for whoever comes first**: "Your AI is your travel agent.", on one line in every
  language; one main action, **Plan it with your AI**; Create account and Sign in as two
  plain buttons right under it; then See an example · Load a file · Paste trip in a quiet
  row. The Home Screen's steps only when TIMP is not installed, this phone's first.
- **You**: the account first; this phone's settings as rows with their value (language,
  theme, your currency, the map with its key), opened in place; the Home Screen's steps as
  a row only when not installed; About small at the end.
- The assistant's sheet says that with an account the chat can be linked and change the
  trip itself.

## 4.10.1

- **Italian**: a time in a warning reads right when it is a part of the day ("c'è già … nel
  pomeriggio", no longer "alle pomeriggio"); moving days and an assistant's moves said the
  part in English and the dates as 2027-05-17: now as the language says them. Also
  "chiuso il …" for a date, "Giorno 2, sabato 15 maggio" over the warnings, "Aggiungi al
  nuovo giorno 5", and no more "1 tappe".
- **An expense paid "Before"**: the date starts at the day before the trip's first, and its
  field shows a pencil to change it, not the phone's arrow.
- **A stop's cost is the expense's block**: whose it is first ("For the trip" or "Only
  mine", with who sees it), then how much, large; a private cost added below, set apart.
- In Italian an expense's name is asked as "Per" (voli, hotel, …), no longer "Cos'era".
- **A row of chips longer than the screen** (the trip's cities, the days of a long trip)
  fades at the edge it goes on past, instead of being cut clean; with a sixth chip the row
  shrank to a sliver (a class name it shared with the ⋯ button): fixed.

## 4.10.0

- **A day's form, rethought** like the stop's: what the day is about and its city first;
  under the city, the trip's cities as chips (one tap, one spelling, so the day keeps its
  colour). Where you sleep and the notes are a row each, with their value; the night gets
  its note (check-in, a door code), and "Same as day 3: …" takes the night before in one
  tap. Cancel and Save stay at the bottom; Delete is the last row and says what goes with
  the day, counted.
- **Deleting a day** leaves the private expenses paid there in place, no longer at a stop
  (they kept pointing at a stop that was gone).
- **An expense's form, rethought**: whose it is first ("For the trip" or "Only mine", the
  same words as a stop's cost), what it was, the amount large, then when it was paid as
  chips: "Before" (with its date, today at first) or a day of the trip. A private expense
  paid at a stop says where. "Add expense" and Cancel at the bottom; an error shows under
  its own field.
- The day chips centre their text, also with a single word ("Before", a city).

## 4.9.1

- **Moving a day**: in the swap's summary a date no longer breaks in the middle ("Sun May /
  16"); each date stays on one line.
- **The README's screenshots retaken** from 4.9 (they were of before 4.x), with one more:
  moving a day, with what to know. Their alt texts say what they show now.

## 4.9.0

- **Moving days.** At the bottom of a day, "Move this day" (no more "+ Day": a new day
  comes from the stop form's day chips). Two ways, one sheet:
  - **Swap with another day**: the two programmes trade dates (stops, plans, notes,
    title, city); each date keeps its own place to sleep and its weather.
  - **Join into another day**: its stops go to the end of the other day and the day goes
    away. A day with plans moves whole (swap only); it says why.
  - What to know is said before saving, by stop: closed that day, already booked, a time
    that falls on another stop, a group you are leaving. Done and skipped ticks and
    private expenses follow the stops.
- **An assistant's changes that move stops** say what to know there once applied (closed
  that day, already booked), with Undo.
- **Undo moves things back too**: after a change that moved stops (the form, an
  assistant's changes), Undo also brings their ticks and private expenses back.
- **Alternatives**: the line on their left stops at the last option, also at the end of a day.
- **Spacing has names** in the design system (R17): tight, related, group, section. The
  share and devices sheets use them (the button sat too close to the link and the text).

## 4.8.1

- **The search's places have a box**: a tap on a place shows it on the small map; its box
  takes it, the map closes and only it stays; its box again brings the others back.
- **On Android the form went wider than the screen** once a place was taken (a long
  address in its row): fixed, and checked by the tests with a long address.
- **No floating "+"** on a day: "+ Add a stop" is the last row of the list, every day (it
  was missing on the day itself, and covered the stops on the others).
- The form says **Name**, **Kind** and **Name on the sign**; one "+" in "+ Add a private cost".
- **A day gone shows its weather's sign and highest**, quiet, without "was".
- **The hours of light have their own sign** (the sun's arc over the horizon), no longer
  the same sun as the weather beside them.

## 4.8.0

- **Adding a stop, rethought.** One field, "Name, address or link": a link or a place
  from Google Maps is read at once; a name is searched (Search, or Enter) around the day,
  up to three places with their kind and how far, the first taken and shown on a small
  map. The day is a row of chips, "+" for a new day. The rest is a row each, with its
  value, opened in place: kind, how you get there, booking, cost, closed on,
  description, position. The name as on the sign is small and only if you want it. The
  buttons stay at the bottom and say what they do: "Add to day 2", "Move to day 3".
- **Moving a stop says what to know first**: closed that day, already booked, the time
  already taken there, a choice of the same name there. Nothing is blocked.
- **No more blue underlined links for actions**: the time is "Time | Part of the day";
  "Choose for everyone" is a button; the others are plain text buttons (R16).

## 4.7.2

- **The assistant says when the trip is ready**: after the JSON (one line, which a chat
  writes bit by bit) it adds a short line saying it is complete and can be pasted into
  TIMP; the format guide and every message for an assistant ask for it.
- **A trip copied before it was finished** is told apart: "The trip is cut short: wait
  until the assistant says it is ready, then copy it again", not "not valid JSON", and
  nothing to send back to the assistant.

## 4.7.1

- **Compact JSON from the assistants**: the format guide (`llms.txt`) and every message
  for an assistant (a new trip, changes, corrections) ask for the JSON minified on a
  single line: one line to copy, and the chat stays readable (tried with Gemini).
- **Changes for a trip that is not on this phone** (a private window closed, the
  browser's data cleared): said as it is, no longer as a mistake of the assistant; what
  is copied for the assistant asks for the whole trip with its changes.

## 4.7.0

- **What the group sees**, on a shared trip: two boxes in the trip's sheet (⋯), unticked
  to start. **Where I go**: the people on the trip see the options and plans you choose
  only for you; you see theirs, a circle each beside the option or plan ("You and ugo";
  "Elsewhere: ugo" when you go with the group). **Ticks for everyone**: a stop ticked by
  one is done for all who ticked the box, with who did it under it. Never seen by a
  linked chat, a published page or a file. Needs the sharing service 1.12.0.
- Fixed: since 4.3.0, on a trip on the account, ticks after the first one reached your
  other phones only once the trip was opened again.

## 4.6.2

- With an assistant: switching between "A new trip" and "Change this trip" no longer
  changes the sheet's height; the two fill its width. Clear is a button beside the field,
  only when there is something to clear.

## 4.6.1

- The history, on the account: who made each version ("ugo, in the app") could vanish
  from the rows when the service answered while the rows were still coming (4.5.0). Now
  the names stay.

## 4.6.0

- **Trips, new**: a tap on a trip's card opens the trip (on today if it is under way);
  ⋯ opens its sheet, with History, Save the file, Share, Lock and, apart, Delete.
- **A trip's state in signals** on its card, only when there is something to know: not
  synced, changes not in a file, shared with you, published, locked. Its version and
  where it is kept are in its sheet; "loaded on" is gone.
- **With an assistant**, one sheet for Trips and Welcome: a new trip or a change to the
  open one; 1 Copy the message, 2 Paste its answer. The draft stays on the phone.
- **One Paste**, in Trips: it takes anything (a trip, an assistant's changes, a place
  from Google Maps). The floating Paste is gone.
- **Messages at the bottom go by themselves**: four seconds; with an action (Undo, Save
  the file) ten. A finger on one keeps it.

## 4.5.0

- **Every sheet opens at once**, on the tap: what comes from far (the history, the
  people of a trip, passkeys, linked chats) arrives inside it, and such a sheet is tall
  from the start, so nothing moves when it comes. The history no longer waits for the
  service to say who made each version: the rows come first, the names after.
- **Finding positions**: a tap on a row shows the point found on a small map in the
  sheet, with the day's other stops around it; the tick takes it. Verify no longer
  leaves the app for Google Maps.
- One sheet for all (`js/sheet.js`): the same title and ×, a tap outside or Escape
  closes it. Measured in the tests: a sheet that takes more than 100 ms to appear fails.
- **You** has no Back link: the circle at the top right, which opens You, is the way
  back from it.

## 4.4.0

- **The weather**, from today to 3 days ahead: the day's sky and its lowest and highest
  temperature next to sunrise and sunset.
- **A warning only where it matters**: on a park, a view or a walk, at its time: storm,
  rain, strong wind; heat and cold with what to do. In the day's line: the first and how
  many stops, and the day's other plan as its action. A museum in the rain says nothing.
- A day gone keeps the last forecast it had ("was 21°, sun"), on this phone.
- From MET Norway (CC BY 4.0, named under You, About), through TIMP's service: only a
  place rounded to about 10 km leaves the phone. Needs the sharing service 1.11.0.

## 4.3.0

- **Only for me**, on a shared trip: choosing an option asks "Only for me" or "For
  everyone". Only for me: nobody else sees it, and the trip gets no new version. Your
  choice is marked "Only you", with the group's named under it; the numbers, the route,
  the map and the costs follow yours. Choosing the group's option again takes you back.
- Shared to read only: an option is chosen only for you at once, with Undo.
- **Ticks, skips, the plan you look at and your own choices** now reach all your phones
  on the account (until now they stayed on one phone). They stay yours: never in the
  trip, never seen by the people it is shared with, nor by a linked chat.
- Needs the sharing service 1.10.0 (the service keeps a personal set without expenses).

## 4.2.2

- **List | Map while scrolling** keeps your place, like a larger or smaller map: the
  stop you were reading stays at its line, just under the map or the bar.

## 4.2.1

- **The map** has an edge and a shadow at its bottom: the stops slide under it, clearly.
- **Larger and smaller map while scrolling** push the list down instead of covering it:
  the stop you were reading stays just under the map, at the same line. (4.1.7 measured
  it after the map had already grown.) Checked in Chrome and in WebKit.

## 4.2.0

- **Parts of the day**: a stop's time is a clock time or one of seven parts: sunrise,
  morning, midday, afternoon, sunset, evening, night. The form offers only these, so a
  time never wraps. In the list each part has its sign, the sun on its arc then the
  moon; sunrise and sunset show their real time where the day is ("Sunset · 20:12").
- Words written before ("Evening", "Pranzo", "Cena", in several languages) are shown as
  their part and keep their place in the day; files are not rewritten. Another word is
  shown as written, and the check warns.
- **All day**: a stop with no time goes at the top of the day.
- The format and the guide for chats (`llms.txt`) say it; the design system has rules
  T1–T5 and a Time section.

## 4.1.7

- **The map**: larger and smaller at once, without the lag, and the list is pushed down so
  the stop you were looking at stays under the map. Holding a stop's name shows it on the
  map, like its number.
- **Zoom**: the app no longer zooms with two fingers; the map does, also when a pinch
  starts on the names of a day's places. Text still grows with the phone's text size.
- **The row of days** runs to the end of the bar on Info, Trips and You.
- **A day's notes** in its form: one field each, with ✕ to take one away and "+ Add a
  note". They used to be one box where notes ran together.
- **A day with one stop** draws no line.

## 4.1.6

- **The app is now checked in WebKit**, Safari's engine, on every change
  (`tools/webkit.mjs`: WebKitGTK on Linux in the CI, Safari on a Mac; no new dependencies): no page wider than the screen, even with very long
  texts; the bar of one size on every page; the map still under the bar; a search field
  Safari does not zoom into, with its results fixed under the bar.
- Tests: Chrome gets a minute to start on a busy runner, and a second try.

## 4.1.5

- **iPhone**: a day was wider than the screen (Safari sized the page by the full length
  of a line kept on one line, such as the day's line or a folded description): the cards
  went past the right edge and their circle could not be seen. The page's column is now
  never wider than the screen, and the e2e checks it on every day.

## 4.1.4

- **Search in the bar**: the lens becomes ✕ and the field takes the title's place; only
  the circle of you stays. The results fill a panel fixed under the bar that scrolls on
  its own: on Android it no longer moves or shrinks with the results and the keyboard.
  ✕, Escape, the circle of you or another page close it. One ✕ only.
- **A day's notes** are found by their own words: searching a city no longer lists every
  note of its days.
- The design system's rules (S5, S6) and page follow.

## 4.1.3

- **iPhone**: with the app installed on an iPhone with a notch, the map stays right
  under the bar (it went partly under it), and the list goes to now, to a search result
  or to a stop chosen on the map, under the bar too. The search field no longer makes
  Safari zoom the page. On Safari before 16.2 the ring of the next stop, the line of now
  and the marked words stay.
- **The trip's title**: the sign that opens the list of trips sits beside the title and
  its dates, in line with the search and the circle of you.

## 4.1.2

- **The map no longer moves** when the list starts to scroll: it is right under the bar
  from the start (it began 16 points lower, then climbed).
- **Larger map**: the button with the corners makes the map larger, and smaller again;
  the whole day is framed again, and the choice is kept. Before, it only framed the day,
  which the map already showed. The map starts a little lower.

## 4.1.1

- **List | Map** moves to the end of the row of days, and keeps its place on every page
  of a trip: going to Info, Trips or You no longer changes the bar, and the page no
  longer jumps by two points. The trip's title has more room.

## 4.1.0

The map, in the design system ([design/README.md](design/README.md), M1–M9).

- **A view of the day**: List | Map in the top bar. The map takes the heading's place,
  right under the bar, and stays there while the day's stops scroll under it.
- **Pins are stations**: the stop's number in its kind's colour, the same sign as in the
  list; done, empty and grey. A tap on a pin brings its stop just under the map, marked
  (no card on the map); a tap on a number in the list shows its pin.
- **The lines are always there**, in dots where you have been. No switch for them, and no
  choice between map and sketch: the sketch comes by itself without a connection.
- **Two controls**: my position (asked of the phone only when tapped; it stays on the
  phone) and the whole day. Zoom with the fingers.
- The design system's page shows the map too.

## 4.0.1

- **A group of alternatives with no choice yet** no longer draws a stray piece of line in
  the middle of its card.
- **The design system as a page** (`design/index.html`, published at `/design/`): the
  tokens with their contrast in the theme chosen, the line of the day, a stop, the
  alternatives, the day, the day itself, the signals, search, accessibility; everything
  drawn with the app's own styles. Never kept offline.

## 4.0.0

The design system ([design/README.md](design/README.md)): one set of tokens, rules for
every screen, accessibility in each. This release brings it to the day.

- **Tokens** (`design/tokens.json`, `css/tokens.css` made from it): colours checked for
  contrast in both themes, seven text sizes in rem, spaces, radii, durations. **Inter**,
  kept with the app (no request at startup, offline). "Reduce motion" is followed.
- **The map is always light**, in the dark theme too; pins are never lighter than their
  kind's colour, so their numbers stay readable.
- **The top bar**: the trip is the title (a tap opens the list of trips), List | Map, you;
  the days under it, today called so.
- **A day**: its heading with its city written as the name of a line. **The day's line**:
  what matters today in one place (closed doors and bookings of the stops ahead, choices
  to make, stops without a position, the notes), the first and "+N", each with its action.
- **A stop**: a card of its own on the line of the day, its number in the colour of its
  kind (the same sign as on the map), the time above the name, the name on two lines,
  one signal and "+N". Opened: every signal, the description, then "Go" (Map, Directions,
  TheFork) and, quieter, "Change" (Edit, Skip, + Alternative): no more ⋯. Done: a tick
  in ink.
- **Alternatives**: chosen, the option and "+N"; opened, the options as a choice to make;
  with no choice yet, dashed, the options in view.
- **On the day itself**: the list goes to now, a mark says how long until the next stop,
  which is open; the stops done are in one line; when the next stop's card leaves the
  screen, a bar at the bottom brings it back and gives Directions from where you are.
- **Adding** is the last row of every day (a new stop, or what a chat wrote); + floats on
  the other days only.
- **Accessibility**: every control named and its state said, areas of 44 points, stop
  names as headings under the day's; checked by the e2e.
- **Search**: a lens in the top bar searches the whole trip as you type, offline: names,
  local names, descriptions, addresses, labels, groups, plans, the days' notes; without
  accents or case, every word found. A result shows the stop's sign, its day and time,
  the word marked; a tap goes to the stop, open and in view (`js/search.js`).

## 3.32.2

- **A stop without a position** has a crossed sign where its number would be, instead of
  the "no position" label: a tap finds its position (that stop only).
- **The search for positions** no longer jumps while it searches: the rows have their
  final size from the start, and only the one that changes is drawn again.

## 3.32.1

- **A phone that had the app of before when its shared trip was converted** (3.30.0)
  sends its changes once updated. The service refuses, from an app of before, a version
  with stop ids made from titles on a converted trip; this app now converts the changes
  not yet sent when it starts. And if the app of before joined the converted trip with
  them (it joined without converting: a stop it changed kept twice, a removal undone),
  that join is made again with this app's, first: nothing twice, nothing lost.

## 3.32.0

- **Alternatives for one moment of the day**: a meal at one of three places, one museum
  or another. They are stops like the others in the same day, with the same `choice`
  ("Lunch"), the one the day goes to `"chosen": true` (two optional fields: the format
  stays `travel-in-my-pocket/2`; an older app shows them as stops one after the other).
  The day shows the group's name, the chosen option as a stop, the others in one line;
  a tap opens them all, with **Choose this** and **+ Alternative**. The number, the
  route, the map and the day's costs follow the chosen one; a group with none chosen
  says "1 choice to make", with what it may cost. **Add an alternative** in any stop's
  ⋯; a tick on an option not chosen asks whether you went there; moving one asks
  whether it goes alone or with its group. Not chosen ones stay in the trip.
- **The plan a day goes with is in the trip**, for everyone (`"chosen": true` on a plan;
  without it, the first). Looking at another, **Choose … for everyone**.
- **On a shared trip, a change everyone will see** made with one tap (choosing an
  option or a plan, restoring a version) asks first, saying who will see it. Made with a
  form and Save, it is not asked: a message says it was saved for everyone, with Undo.
- **Assistants** see the groups in the outline (`Lunch: chosen`, `Lunch: option`), add an
  option with the same `choice`, and choose one with `"chosen": true` (the others lose
  it). The guide says: plans only when the whole day changes; for one meal, a choice.
- **History** says it in words: "Dinner: Rifugio chosen", "Lunch: + Mercado".
- **Positions: Leave as it is.** After a search, with nothing ticked (a train has no
  position on purpose), the line about stops without a position moves below the stops,
  as after saving some.

## 3.31.0

- **Positions for the stops that lack one, all at once.** Stops an AI assistant wrote
  often come without a position: no pin, no route. A line above the day's stops says how
  many, with **Find**: each one is searched as the stop form searches it, then shown to
  be checked before anything is saved (the place found, its kind, how far it is from the
  other stops, **Verify** on Google Maps). A result more than 30 km away comes unticked.
  The ticked ones are saved as one new version; what is left moves below the stops. Not
  on a trip that cannot be changed (locked, someone else's page, shared to read).
- **The day's notes in one line**: how many, and the start of the first. A tap opens
  them all, numbered; open or closed is remembered for the trip on this phone. Before,
  each note was a box of its own, and with four of them the stops started halfway down
  the screen.

## 3.30.0

**Every stop has an id of its own, unique in the trip.** Before, a stop's id came from
its title (`lunch`, `lunch-2`) and was unique only in its day or plan: the same id could
be in two places of a trip, and a join had to guess which stop was which. Now:

- **A new stop gets a random id**: twelve characters, `0-9` and `a-z`, the last one a
  check. Two stops with the same title are two stops, also when two phones add them.
- **The ids of before become ids of their own by a fixed rule** (the SHA-256 of the
  trip, the day and the old id): every phone, the sharing service and a join make the
  same id from the same old one, without asking each other. The app converts the trips
  only on the phone when it starts, as a new version made from the one it had: the same
  version on every phone. Trips on an account are converted by the sharing service, once
  for everyone. Ticks, skips and the private expenses paid at a stop follow; History says
  "Stops given ids of their own".
- **A stop copied with its id** (an AI assistant that copied a stop in the file, a file
  edited by hand) is two stops: the original keeps the id (the one where the version the
  file was made from has it), the copy gets its own. On loading a file, on changes from
  an assistant, in every join.
- Changes from an assistant that still name a stop by its id of before (an outline read
  before) find the stop it became. Bringing back a version from before (History →
  Restore) gives its stops the ids they have now.
- Joins of a version from before with one converted join stop by stop, as if both were
  converted: checked on random edits, with phones of before and copies among them.

The format does not change (`travel-in-my-pocket/2`): the new ids follow its rule, so an
older app opens the trips. For contributors: `js/ids.js`; `addStop` takes the id as a
fourth argument in the tests.

## 3.29.0

Joining two versions, made robust. After #1 we stopped trusting hand-picked cases: the
joins are now held to their rules on thousands of random edits made on two phones, and
on three phones that edit, bring back old versions and sync in any order. That found,
and this release fixes:

- **A join that made an invalid trip**, which then could not be synced: a plan added to
  a day on one phone (or by a linked chat) while a stop of that day changed on another;
  a plan removed on one side while one of its stops changed on the other; each side
  removing one of the last two stops, plans, days or expenses.
- **Notes, closing days and lines of the Info page** added on two phones: both are kept.
  Before, one of the two was lost.
- **An expense added on one phone** while the other removed the last one: kept.
- **A stop doubled** after it was moved on one phone and changed on another, also when
  its id is used in another plan of the trip; or brought back on two phones with
  History → Restore and moved on one.
- **Stops out of time order** after a join, when one side changed a time.
- Joining a version with a copy that changed nothing gives that version, exactly: no
  extra versions.

For contributors: `test/merge-properties.test.mjs` (400 random cases in every test run),
and a weekly workflow that tries 20,000 more. A new kind of edit gets its step there.

## 3.28.1

Two fixes from the first outside contribution: thank you,
[@Akkatrone](https://github.com/Akkatrone) ([#1](https://github.com/Frafal/TIMP/pull/1)).

- **A stop moved to another day on one phone, and changed on another** (or by a linked
  chat), no longer comes back twice after the two are joined: it is on its new day, with
  the change. When both move it, the same side wins on every phone.
- **Use as a base** keeps a place's closing dates as they are, instead of moving them
  with the trip to days when the place is open. From a page with hidden dates, whose
  dates are not real, they are left out; closing days of the week stay.
- Tests: every stop moved on one side and changed, or moved elsewhere, on the other; 200
  random pairs of edits, joined in both orders.
- **README** much shorter: what the app does, how to start, how to make a trip, the
  account and linked chats, privacy in short. The details moved to
  [Using the app](docs/using-the-app.md), [Privacy](docs/privacy.md) and
  [Google Maps](docs/google-maps.md).
- The checks need Node 22 or later (CI on 22 and 24); the e2e says why when it fails.

## 3.28.0

Linking a chat app, said where it is needed.

- **You → Linked chats → Link a chat**: the connector's address, with Copy, and the
  steps for Claude and ChatGPT. Before, the app said to add a connector without saying
  which address.
- **README**: "With an account" (sync, sharing, publishing, lock, history) and "Link a
  chat app (Claude, ChatGPT)": how, and what a linked chat can and cannot do.
- **llms.txt**: a chat with TIMP's tools uses them, not files; one without them can be
  linked.

## 3.27.2

- History: an open version lists every change, however many (no more "and N more"),
  and closes with a tap anywhere on it.

## 3.27.1

- History: versions made before the service kept how they were made no longer say
  "in the app" (some were made by a chat): only who made them, on a shared trip.

## 3.27.0

The history of a trip, easier to read.

- **One line per version**: what it changed first, with how many more changes; a tap
  opens it, with every change and "Restore".
- **Who made it, and how**: for a trip on the account, "in the app" or "with Claude"
  (the chat app that made it), and the name of whoever made it on a shared trip.
  The service says so (`via` in a trip's history, new in the contract).
- **What changed besides the stops**, in words: the day and what of it (notes, night,
  name or city, plans; a day added or taken away), and the trip's own (practical info,
  expenses), instead of "Other changes".
- For chat apps: to change a day's notes, the whole list as it should be.

## 3.26.0

Published trips, from their page into the app.

- **Open in TIMP**, on a published trip's page: the trip on your phone, read only (with
  the map, offline), under "From others" on Trips, with who published it. Opened again,
  it is brought up to date. It is theirs: it never goes to your account, and you can
  delete it whenever you like.
- **Use as a base**, on the page or on that trip's card: a copy all yours, from the first
  day you choose (asked when its dates were not published), that you change as you like
  and that syncs like your other trips. The original learns nothing of it.
- The copy says where it came from: "Based on … by @…", with the page's link. In the
  file: `basedOn` (`url`, `title`, `by`), written by the app.
- A trip published without its dates shows the day of the week and "Day N", never a
  made-up date.
- **Sheets**: a long title wraps beside the ×, which keeps its size; the buttons beside
  long names (Remove, Unlink, Take off) too.

## 3.25.1

- **Passkeys and devices, Linked chats, Share** open whole: their lists are loaded
  first, so the sheet no longer opens empty and then grows under your finger. The
  button you tapped waits meanwhile.

## 3.25.0

Publishing a trip, with the link.

- **Share → With the link → Publish**: a page anyone with its address can read, even
  without the app; it never shows up in searches.
- **What goes out is shown first**: booking codes, phone numbers, emails and where you
  sleep are found in the trip and taken out (ticked) unless you keep them. Your private
  expenses, a Google key and the trip's history never go. The service makes the page
  from the version on your account, with the same rules: no phone can publish more.
- **Dates**: as "Day 1, 2…" with the day of the week and the month (a trip not done
  yet), or the real ones.
- **Then**: the page's address to send or copy, **Publish again** after changes (the
  same address), **Withdraw** (the page then says it was withdrawn). The card says
  "With the link".
- Published under CC BY 4.0: whoever copies it says it is yours.

## 3.24.1

- **Trips** stays in view at the top right, next to the circle: on a phone the days
  scroll on their own and no longer push it out of sight.

## 3.24.0

You: the account and the settings in a place of their own.

- **The circle at the top right**, on every page: your initial when you are signed in
  (a photo, one day), a person when not. It opens **You**.
- **You** has the account (who you are, since when; passkeys and devices, linked chats,
  export, sign out, delete; or sign in and make an account), then the **settings of
  this device** (map and Google key, language, theme, your currency, install), then
  the app's version.
- **Trips** has only the trips: the open one, the others, loading and pasting, the AI
  assistant. When you are signed in, one line says whether they are synced, with Sync
  now (and the trips taken off this phone, to bring back).

## 3.23.0

Safer account, after a security review.

- **Linking a chat app** asks for your passkey again when you did not sign in during the
  last few minutes: a link lasts longer than a session, so a phone left open is not
  enough to make one.
- **A recovery code resets who can get in**: the new passkey made on this phone replaces
  all the others (a lost phone's passkey stops working), every other device is signed
  out, and every linked chat is unlinked. The codes now say plainly that whoever has one
  can get into the account.
- **Removing a passkey** also signs out the devices that signed in with it.

## 3.22.1

Faster with big trips.

- Comparing and hashing a trip (`canonical` in `js/version.js`) in one pass: the same
  text as before, held to it by a test, so every version id stays the same.
- Checking a trip asks each time zone once, not once per place.
- On the sharing service, with these and its own changes, a change to a 60-day trip
  costs about a fifth of the CPU it did.

## 3.22.0

Recovery codes, for when every passkey is lost.

- **Passkeys and devices → Recovery codes**: ten codes, shown once, to copy or save as a
  file and keep away from the phone. How many are left, and when they were made. New
  ones replace the old (asked first); making them asks for your passkey again when you
  did not just sign in.
- **Lost your passkey?** In the form to make an account: your handle and one code, and
  the phone makes a new passkey. Every other device is signed out (a lost phone too);
  the code works once.

## 3.21.0

Passkeys and devices.

- **Trips → Account → Passkeys and devices**: the account's passkeys, with the device
  each was made on, when added and when last used; the devices signed in, this one
  marked.
- **Add a passkey on this device**, so a lost phone does not lock you out. **Remove**
  one you no longer use; never the last. Both ask for your passkey again when you did
  not sign in during the last few minutes.
- **Sign out all other devices**, at once: they need a passkey to come back.

## 3.20.0

Sharing a trip, from the app.

- **Share** on a trip of yours on the account: who sees it and what they may do (see
  it, change it), with Take off; the invites not accepted yet, with Take back; a new
  invite as a link, for one person, for 14 days, sent however you like.
- **A link received** opens the app: sign in (or make an account), and the trip joins
  yours, shared with you; on every phone of yours at the next sync.

## 3.19.0

The Trips page, for people who travel a lot.

- **The open trip on top**, in full: under way (which day of how many), coming (in how
  many days) or over, its dates, and what you can do with it.
- **My trips below**, one line each: title, dates, days, and small signs (locked,
  shared, not synced). A line opens to the trip's details and its Open button.
- **Grouped by when**: under way, coming, then past by year, the latest first. Or one
  list **by name** or **by recently loaded**; the choice is kept.
- **Find a trip** by its title or a city, when there are many.

## 3.18.0

Locked trips.

- **Lock** on a trip's card (Trips): the trip stays at its version. No edits, no
  changes pasted from an assistant or made by a linked chat, no file taken into it, no
  older version brought back, no deleting, until you unlock it. Ticks and private
  expenses still work: they are not the trip's version.
- **On your account** the lock is the owner's, for every phone and for the people the
  trip is shared with; a phone that had changes waiting says so on the card and keeps
  them until the trip is unlocked. A trip on this phone only is locked on this phone.

## 3.17.0

Private expenses for chats, only if you tick them.

- **Connecting a chat app**: when it asks for your private expenses too, the question
  shows "Also my private expenses: read them and change them", not ticked. Left so,
  the chat reaches your trips only. Ticked, it can read your private expenses with the
  trip, add and change them; taking one away still needs your yes, as for stops.
- **Linked chats** says which chats can reach your private expenses.

## 3.16.0

Your data, yours.

- **Trips → Account**: one place for what you can do with your account: the linked
  chats, a copy of your data, signing out, deleting it.
- **Export my data**: a file with everything the service keeps about you, readable:
  your trips and those shared with you, your private expenses, the linked chats, and
  what the service noted (sign-ins, chats, deletions).
- **Delete account**: for good, asked twice: write your handle, then your passkey is
  asked. Your trips and private expenses go from the service, also for the people you
  share them with; what you wrote on other people's trips stays in their history,
  without your name. The trips on this phone stay, on this phone only.

## 3.15.0

Chats that change your trips; deleting for good asks for the trip's name.

- **Delete from my account** now asks once more: write the trip's name, and only then
  "Delete for good" can be pressed. It goes from every phone and for the people it is
  shared with, so one tap is no longer enough. "This phone only" asks as before.
- **Claude, ChatGPT and other chat apps can change your trips** (on the sharing
  service): they change the version they read and their changes join those made on
  your phones; anything they would take away or empty, they ask you first. They can
  also put a new trip on your account. Your private expenses stay out of their reach.

## 3.14.1

Sync that says what went wrong.

- **One trip does not stop the others**: if the service fails on a trip, the others
  still sync; that trip's card says "Not synced" and why, and the next sync tries it
  again. Before, one failing trip stopped every trip after it, with only "Sync did not
  work" to see.
- **Put on my account**: a trip marked "No longer on your account" (deleted from the
  account on another phone, or no longer shared with you) can go back on it, as yours.
- The service let a trip deleted from the account block the same trip going on it
  again (the example, loaded once more): fixed there.

## 3.14.0

Linked chats.

- **Trips → Linked chats**: the chat apps that can reach your trips, what each can do,
  since when and when it was last used. Unlink stops one at once; to link it again you
  start from the chat.
- **Chats can read your trips**: in a few words, the trip day by day with the ids of
  its stops, then a day, a stop or the practical information in full. Your private
  expenses stay out.

## 3.13.0

Your trips in Claude and ChatGPT: the first step.

- **A chat app can ask for your trips**: connecting TIMP in Claude, ChatGPT or Claude
  Code opens the app, which shows who asks, what it will be able to do (read your trips,
  change them) and where the answer goes. You allow or deny, signed in with your
  passkey; the chat app gets a key of its own, never your passkey or your session. Only
  on a copy of the app with a sharing service, and only with an account.
- For now the chat lists your trips. Reading their days and stops, and changing them,
  come next.

## 3.12.2

Asking an AI assistant, from the phone.

- **Write your request in the app**: a box for the trip to write ("Your trip") and one
  for the changes to the open trip ("What to change"). Copy makes the whole message,
  with your words as its last line: in the chat you only paste and send. What you wrote
  stays on the phone until you clear it, one draft per trip.
- **The messages end with the line to fill in**: the format and the trip come first.
  With an empty box, the part in brackets is there to complete in the chat, right
  where the cursor is.

## 3.12.1

Deleting a trip that is on your account.

- **Delete asks where**: from this phone only (it stays on your account and your other
  phones, and is not downloaded here again, until "Bring back trips taken off"), or
  from your account (gone from every phone, also for the people you shared it with).
  A trip shared with you: this phone only, or leave the sharing.
- **A trip deleted on another phone, or no longer shared with you**, stays on this
  phone, marked "No longer on your account", and is no longer sent: before, every sync
  failed on it.
- **A new phone** that signs in shows the trips that arrive from the account: before,
  they came but nothing opened them.

## 3.12.0

Your trips on every phone.

- **Sync**: signed in, your trips go to your account and come back on your other
  phones, by themselves: after every change, when the connection comes back, when you
  open the app, or with "Sync now". The same rules as two files: what one side has is
  taken, what both changed is joined, the same version on every phone.
- **Private expenses** sync too, for you only: joined by expense, what changed wins and
  what you delete goes from your other phones as well.
- **Trips shared with you** come down; read-only ones keep your changes on your phone.
- A synced trip no longer asks to be saved as a file: the account keeps it. Files work
  as before.

## 3.11.0

An account, if you want one.

- **Account**, at the top of Trips and on the welcome screen, only on a copy of the app
  that has a sharing service (built with `--share`). Created with an invitation code
  and a **passkey**: no password, no email; the phone makes a key that never leaves
  it, opened with your fingerprint, face or PIN. Sign in again on any phone with the
  same passkey; sign out when you like. Without an account the app is as before.
- **The sharing service's API is a contract** (`js/share-api.js`): every route, what it
  takes and answers, checked on both sides; `contract/v1.lock.json` and
  `tools/check-contract.mjs` keep it from breaking. Next: your trips synced between
  phones, and shared with people.

## 3.10.0

Maps you can read, wherever you are.

- **The map of OpenStreetMap is drawn by the phone** (MapLibre, with OpenFreeMap's
  vector tiles), instead of being a mosaic of pictures. Names are in the app's
  language, or in Latin letters, and under them as on the signs when the place writes
  in another script: "Kyoto" over "京都市", "Shibuya Station" over "渋谷駅",
  "Jongno 3-ga" over "종로3가". In Europe nothing changes but the look.
- **A real dark map** in the dark theme, instead of the light one turned around.
- **Sturdier**: if OpenFreeMap does not answer, the same map comes as pictures from
  OpenStreetMap, as before. A phone without WebGL keeps the sketch.
- MapLibre takes the place of Leaflet. It is downloaded the first time a map is
  opened, not with the app: the interactive map needs a connection anyway.

## 3.9.0

Ready for trips that are not only yours.

- **Two trips with the same name and first day** have the same id. A file that shares
  no version with the trip on the phone (a friend's trip, say) was offered for a
  merge; now the app asks, and can keep it as a trip of its own, under a new id. It
  can still join them, for the same trip written again from scratch.
- **Changes say which version they were written for.** The outline for an assistant
  names the trip's version, and the changes carry it back in `from`. If the trip has
  changed on the phone in the meantime, the changes are applied to the version the
  assistant saw and joined with what came after, as two files are, instead of
  landing on a trip the assistant never read.

## 3.8.1

Buttons that feel like buttons.

- **No box around a tapped button**: the phone's own tap highlight, a rectangle that
  ignored the round shape of the buttons, is gone everywhere. A pressed button gives
  way a little instead; links and rows fade while pressed.
- **No ring after a tap**: the app puts the focus back on the button it draws again,
  or on the first button of a dialog, for keyboards and screen readers. After a tap
  that showed a ring wider than the button, on iPhone above all. Rings now show only
  after a key.
- Text on buttons is not selected by a long press, and hover effects stay with the
  mouse: on a phone they stuck after the tap.

## 3.8.0

What the trip costs you, and what you keep for yourself.

- **A cost is what you pay**: your share of what is split with others, so a double
  room for two is half its price. The app no longer needs to know how many travel:
  the trip's total is what it costs the person who holds it. In 3.7 a cost was the
  total for everyone; costs written then are worth a look.
- **Private expenses**, for what you buy only for yourself: a watch, a thousand
  onigiri. Under every amount, Trip or Private; a stop can have both, its cost and
  what you spent there privately ("€30 · ¥1,500 private"). A mistake is one tap away:
  change the choice and save, and the expense moves.
- **Kept out of the shared trip**: private expenses are on your phone and in your
  file, but never in a version or a merge. The trip with or without them is the same
  version, so a friend who skips them shares the trip with you as before.
- **You choose what a file carries**: Save the file asks, when there are private
  expenses, whether they go in it (for you) or not (for someone else).
- **A file with private expenses** is recognised: your own are taken; someone else's
  are asked about, in the merge question or in one of their own, and left out unless
  you say so. Those an assistant wrote, no one's yet, become yours if you take them.
- **Info** counts them apart: the trip's costs and the private ones, a list of them,
  and a lock on the receipt.
- **AI assistants** see them in the outline and change them with `"private": true`;
  the format guide says a cost is the traveller's share.

## 3.7.0

What the trip costs, and stops as cards.

- **Stops are cards**, as in the lists of Android (Gmail, Settings): a light card on a
  darker page, a little apart, rounder at the two ends of the list. In the dark theme
  the page is nearly black and the cards dark grey. Done and skipped stops sink halfway
  into the page.
- **What a stop costs**: written in its form (the amount as you type it, "16.000" or
  "4,50", and its currency on two buttons, the trip's and yours, or any other). It
  shows small under the stop's time, in the currency it is paid in; an opened stop has
  it as its last line, and one more tap shows what it makes in your currency, with the
  rate. Next to "2/5 done", the day's total.
- **At the rate of its day**: each cost is converted at the rate of the day it is paid,
  a stop on its day, an expense on the date it was paid, not the day you look at it.
  Days still to come use today's rate, marked ≈, as an estimate that may change.
- **Expenses outside the stops**: flights, hotels, passes, often paid before leaving,
  each with the date it was paid.
- **What the trip costs**, folded at the end of Info: the total in your currency, the
  dollar, the euro or the trip's, how much is done and how much still to come; day by
  day, by kind of place, and the expenses. Or the same as a receipt.
- **Your currency** is a setting of the phone (Trips), taken from its language at
  first: two people on the same trip can each see their own.
- The rates come from Frankfurter (frankfurter.dev, open source, the median of about
  90 central banks for every day). What leaves the phone is only which month: the
  request is always "every currency against the euro, this month", never an amount, a
  place or the trip's currency. Each month is kept on the phone, so costs convert
  offline once it is there. A new exception to "the trip never leaves the device",
  written in the README.
- Trip format: optional `cost` and `currency` on a stop, `currency` and `expenses` on
  the trip. Changes from an assistant can set them: `setTrip`, `addExpense`,
  `setExpense`, `removeExpense`. Older apps load these files and ignore the costs.

## 3.6.1

What a first try on real phones showed.

- **Holding a number** no longer leaves words selected: while the finger is down
  nothing on the page can be selected, and the phone's own menu does not open.
- **Directions start from the stop before** (not skipped, with a place), in the list
  and on the map. The first stop of a day starts from where the night before was
  spent, or else from the last place of the day before. From where you are: Map.
- **The cards on the map** show the name as on the sign and, for a place to eat, the
  review link. On Google Maps a tap outside the card closes it, and its close button
  shows in the dark theme too (the page's dark color-scheme drew it white on white).
- **Paste** opens its sheet first; Paste in the sheet reads what was copied into the
  field, where you see it before Continue. The phone asks for permission only then.
- **iPhone:** the fields of the forms are 16 px, so the page no longer zooms in when
  you type; lists look the same on every phone, and Day and Time line up.

## 3.6.0

- **Hold a stop's number to see it on the map.** The map opens if it is closed, and the
  pin comes to the middle with its card; on the sketch, its badge pulses. Only a hold:
  a tap or a scroll that starts on the number does nothing.
- The TheFork link searches only TheFork's pages, on its site in the app's language
  (thefork.it in Italian, thefork.com otherwise): a list shows at once whether the
  place is there. TheFork lists only its partners, so a jump to the first result
  could land on another restaurant.
- **Lines on and off without drawing the map again.** The lines and the travel icons
  are always drawn and only hidden: the map keeps its zoom and its place.
- **llms.txt says its version**, and what changed in the format version by version, at
  the top. It asks the assistant to remember the version and to read the page again
  before changing a trip later in the chat. The list comes from a new section of
  docs/trip-format.md, "What changed, version by version".
- The messages the app copies for an assistant (change this trip, problems to fix)
  carry the app's version and the guide's address: in a chat that read an older guide,
  that is the signal to read it again.
- llms.txt is shorter: about 535 lines instead of 991. What only matters inside the
  repository (the checker, the code, versions and maps inside the app, the old format)
  is left out between `<!-- llms.txt: skip -->` markers in the docs, and the complete
  example is one stop per line, without the ids the app writes.

## 3.5.0

- **Places to eat.** Three optional fields for every stop, so files written for 3.4
  still load and older apps ignore them with a warning:
  - `local`: the name as on the sign ("一蘭 渋谷店"), shown under the title.
  - `booking`: `required` shows a warning until it is done, `advised` a softer line,
    `booked` the Booked label. Set it in the stop form (Booking: Done after booking).
  - `closed`: days of the week and dates. The stop warns when its day is one of them,
    also after it is moved. Seven day buttons in the form.
- A review link on food stops, from the stop's position or the trip's time zone:
  Tabelog in Japan (searched by the local name), Naver Map in Korea, Yelp in North
  America, TheFork in Europe (through a web search: its own search pages cannot be
  linked by a name). New js/places.js, no DOM. Nothing is fetched by the app.
- The guide for assistants (docs/creating-a-trip.md, llms.txt) has a section on places
  to eat: local names, booking, closing days, how the place works, a fallback nearby,
  and no invented links to review sites. The outline for changes shows booking and
  closing days.
- The example trip: a dinner that is better booked, a lunch closed on Sundays.

## 3.4.0

- **Days in the app.** Each day has its own ⋯, next to Map of the day. **Edit day**
  changes its city, title, where you sleep and its notes, or deletes the day (asked
  first; History brings it back). **Add a day** opens the stop form on a new day after
  the last: a day cannot be empty, so it is made with its first stop. The stop form
  also offers that new day at the end of its list of days.
- **Plans from an AI assistant.** The changes format has `addPlan`, `setPlan` and
  `removePlan`: "add a plan B for day 3 if it rains" gives the day a second plan to
  choose. On a day without plans, the stops it has become the first plan, named by
  `first`, with their ticks; a day left with one plan has plain stops again.
- Plans stay out of the app's forms on purpose: an alternative itinerary is written
  when the trip is planned, and an assistant writes it better than a phone keyboard.

## 3.3.1

- Paste shows its word only at the top or at the end of a page; anywhere in between it
  is only its icon, scrolling up as well.

## 3.3.0

- **Paste**, at the bottom of every page of a trip, next to +: it reads what you copied
  and does what the Share menu does on Android. A place from Google Maps opens the stop
  form filled in; an AI assistant's answer, a trip or its changes, is loaded. On an
  iPhone, where web apps cannot appear in the Share menu, this is the way in: Copy, then
  Paste. If the phone does not hand over what was copied, a field to paste it opens.
  While the page scrolls down it shrinks to its icon; scrolling up, its word is back.
- The time of a stop is chosen from two lists, hour and minutes, instead of the phone's
  clock: Chrome on Android put that clock's Set button off narrow screens.
- The + button is the accent colour in both themes: the dark one was hard to see.

## 3.2.1

- Samsung Internet can install the app again: it failed ("Download failed") with the
  manifest whose share target takes files. It now gets the same manifest sharing text
  and links only (manifest-basic.webmanifest); Chrome keeps file sharing.
- The list of days shows no scroll bar in Samsung Internet either: the bar is drawn in
  room below the list that its box cuts off.
- Dark theme: the + button is a dark raised button instead of a white disc. The page
  declares it supports light and dark (color-scheme), and the manifest gives the colours
  of the installed app's bars for a dark phone, for the browsers that read them.
- The time picker has no Clear button, which pushed Set off narrow screens on Android.

## 3.2.0

Colours that say what and when, sunrise and sunset, and files shared to the app.

- **Colours on the maps.** Each pin is filled with the colour of its kind of place
  (gold for sights, violet for museums, red for food, green for parks, blue for views,
  pink for shops, brown for walks, indigo for hotels); the lines take the city's. The
  shade follows the part of the day: lighter in the morning, full in the afternoon,
  darker after sunset. The numbers in the list and in the sketch's legend, and the icon
  by each title, use the same colours.
- **Sunrise and sunset**, worked out on the phone from the date and the first stop with
  a position (js/sun.js: no network, nothing in the file). The day shows them under its
  date, and the stops after dark have a moon by their time.
- **Android: share a .json file to TIMP.** The app now accepts files in the Share menu,
  such as a trip or a list of changes from Claude or another assistant, besides text
  and links. Android may take a day to notice; reinstalling the app is immediate.
  iPhone does not let web apps receive shares: copy and paste, or Files and Load.
- **No scroll bar on Android.** The page scrolls inside the app instead of the window,
  whose bar Android draws whatever the styles say.

## 3.1.1

- No scroll bars at all: 3.1.0 hid them only on devices that call themselves touch
  only, and some phones do not.
- The bar of days is frosted glass: the page shows blurred under it while scrolling,
  and an edge appears once it has scrolled. The list of days fades out on the side
  where there are more days to scroll to. Day buttons are a little more polished.
- Older Safari (iOS 15.4 to 16.1): solid colours where color-mix() is missing, and the
  link resolver works without AbortSignal.timeout.
- **Lines**, next to Map and Sketch: hides the lines between the stops (and the travel
  icons on them), on both maps. The choice is kept.
- The example trip shows what the app does now: a fourth day in Porto, reached by train,
  with every kind of place, the metro and the flight home, a night that is not a place
  to sleep, two stops sharing a pin, a map of its own for the airport; the bus up to
  Pena; a Google Maps link on a stop; the emergency number to call with a tap.

## 3.1.0

Changing a trip with an AI assistant costs a few lines, not the whole file again.

- **Changes instead of the whole file.** "Have an AI assistant change this trip" copies
  a message with how to write changes and an outline of the trip (a few lines per day,
  every stop with its id). The assistant answers with the changes only, format
  `travel-in-my-pocket/changes`: add, update, move and remove stops; change, add and
  remove days. Paste a trip applies them as one new version, all or none, with the
  reason when one is wrong. llms.txt and the format reference describe it.
- **Android: share the answer to TIMP.** An assistant's answer with a trip or with
  changes, shared to the app, is loaded as if pasted: no copy and paste.
- **A clock for the time** in the stop form: the phone's own time picker. "Write it in
  words" keeps times like "Evening".
- No scroll bars on phones and tablets.
- The note under a day's stops stands apart from them.

## 3.0.2

- The message to give an AI assistant is short again (three lines). It points to
  `llms.txt` in the GitHub repository, which assistants open more readily than the
  app's site; the copy there is checked by `npm run check` and never falls behind.
- For an assistant that opens no link at all, a second button copies the message with
  the whole format.
- At the bottom of Trips, "With an AI assistant": the message to write a new trip, and
  **Have an AI assistant change this trip**, three steps and one button that copies the
  message together with the trip. The answer comes back through Paste a trip, as a new
  version merged like any changed file.

## 3.0.1

- The message to give an AI assistant (first screen, and Trips) now carries the whole
  format, about forty lines made from the table of fields: the assistant needs no link.
  Gemini could not open llms.txt. The message for the problems of a refused file no
  longer points to a link either.
- llms.txt starts with the same short format.

## 3.0.0

A simpler trip file, kinds of places, and Google Maps short links that work.

**The trip file, format 2.** It says what the trip is, and nothing about how it looks:
the app picks colours, draws the maps and chooses the icons.

- Required: `format`, `title`, and for each day its `date` and `stops` (or `plans`);
  for each stop its `title`. Everything else is optional, `time` included.
- No more cross-references: a day has its `city` as a name and its `stay` inside it
  (a name, or `{name, address, note}`); `places` and `stays` are gone.
- Gone, worked out by the app: colours (`color`, `colorDark`), `glyph`, the trip and
  plan `id` (made from title and date when missing), `from`, `mapZones`, `mapImages`,
  `zoneNames`, `mapSplitKm`, `mapLabel`, the stays' `dates`.
- Renamed: `query` → `address`, `reminders` and `note` → `notes`, info `rows` →
  `items` (`number` folds into `text`: a phone number becomes a link to call),
  `map.googleMapsKey` → `googleMapsKey`. `infoNote` becomes an Info section.
- A `type` or `travel` the app does not know yet is a warning, not an error, so newer
  files load in older apps.
- One table in `js/trip.js` describes every field. The checks, the JSON Schema
  (`trip.schema.json`, published with the app for models that follow one) and the
  reference test of the documentation are made from it.
- Old files and the trips on the phone are converted on their own, as a new version
  made from the old one; the same on every phone.

**Kinds of places.** `type`: `sight`, `museum`, `food`, `park`, `view`, `shop`, `walk`,
`hotel`. Each has an icon by the stop's title and on its pin on the map; the stop form
has a row to pick one, filled in from OpenStreetMap or Google when a position is looked up.

**Google Maps short links.** The new link resolver (`worker/`, on Cloudflare Workers)
follows a short link and answers with name, address, position and kind of place. The
app uses it when a short link is pasted or shared; AI assistants that open web
addresses can call it too. It keeps nothing. It is optional: the build gets its address
from the repository variable `RESOLVER_URL` and adds it to the Content-Security-Policy.

Also:

- A link to a street address keeps the house number in the stop's name.
- `llms.txt` and other pages of the site open in a browser where the app is installed:
  the service worker answered them with the app, or with ERR_CACHE_MISS.
- The first screen explains how to have a trip written by an AI assistant, with the
  message to copy; the Trips page has the same, folded.
- The Info page lists the places to sleep with their nights, worked out from the days.
- The map has two views, the interactive map and the sketch: the "Picture" view of
  embedded map pictures is gone with `mapImages`.

## 2.4.0

Trips written by chat assistants (Gemini, ChatGPT…), which read one page and not the
repository.

- `llms.txt` is published with the app (https://frafal.github.io/TIMP/llms.txt): the
  whole format in one page, with a checklist of the mistakes chat assistants make
  first (no "format", "name" instead of "title", places without a colour) and a
  complete example. The build makes it from the documents, so it never falls behind.
- The README tells an assistant reading it to start from that page, and has a prompt
  to copy.
- **Paste a trip**, on the Trips page and the first screen: paste what the assistant
  answered, even with its sentences and the ```json fences around the file. No file
  to save on the phone.
- When a file is refused, **Copy for the assistant** copies every problem with a
  request to fix them following llms.txt, ready to paste into the chat. A text that
  is not JSON says where it breaks.

## 2.3.2

- With the interactive map open, tapping ⋯ or Edit on a stop no longer scrolls the
  page up by the height of the map. The page was rebuilt with the map taken out for a
  moment; it now keeps its height until the map is back.

## 2.3.1

Adding a stop from Google Maps, and the route on the map.

- A street address shared from the Maps app on Android ("Via Roma, 3" and a short
  link) becomes the stop's name and is looked up, instead of being glued to the link
  with no position.
- Positions are searched around the stops of that day first, then anywhere: an
  address without its town is found in the right town. OpenStreetMap is asked at most
  once a second, as its rules want.
- **On the map**, in the stop form: a small map to put the pin by hand, by tapping or
  dragging, when the search got it wrong.
- The field for what Maps shares shows it on several lines.
- A skipped stop leaves the route: the line goes from the stop before it to the one
  after, on the interactive map, on the sketch and in "Open in Google Maps". Its pin
  stays, greyed.
- While a form or a question is open, the page under it no longer scrolls.

## 2.3.0

History, choices when files disagree, and a Content-Security-Policy.

- **History**, on the Trips page: the versions on the phone, each with what it added,
  removed, changed or moved ("+ Museum", "~ Lunch · time"), and **Restore** on any
  earlier one. Restoring makes a new version with the old content, like `git revert`:
  nothing is deleted, and the restore can itself be undone from the History.
- A file that changed separately from the phone no longer merges silently. A dialog
  shows what is new in the file and what is new on the phone, and offers **Join both**,
  **Use only the file** (the file's content, as a new version that remembers the phone's
  changes) or **Cancel**.
- An older file still changes nothing, but its message has **Use this one**, to go back
  to it on purpose, as a new version.
- New way of getting there: **bus**, with its icon by the stop and on the map
  (`"travel": "bus"`).
- A Content-Security-Policy limits where the page may load code from and send requests
  to: the app itself, Google's map servers, OpenStreetMap. It is a second lock behind
  the escaping of trip text. The browser test now fails if the policy blocks anything.
- Trip files do not change; the format stays `travel-in-my-pocket/1`.

## 2.2.0

Versions are kept the way Git keeps them.

- Each version on the phone is a snapshot made of pieces shared with the other versions
  (a stop, a day, a map picture), each stored once under its SHA-256. A version that
  changes one stop adds about 2 KB instead of a full copy of the trip: for a trip of
  100 KB, a hundred changes take about 290 KB instead of 10 MB.
- The history of a version is rebuilt from its parents instead of being stored with
  each one, so it does not grow faster than the versions themselves.
- After a merge, the history lists the versions in the same order on every phone.
- Deleting a trip now deletes its versions too (2.0 and 2.1 left them behind).
- Deleting a trip or a stop asks first, in a dialog of the app with Cancel and Delete.
  It replaces the browser's own box (which claude.ai answers "no" without showing) and
  the second tap on the stop's Delete button.
- The browser database moves to version 3; the full copies kept by 2.0 and 2.1 are moved
  into pieces on first start.
- Trip files do not change.

## 2.1.1

- The message at the bottom of the screen ("New version available", "Save the file")
  uses the whole width: its text no longer wraps one word per line. Messages with a
  button also have a × to close them.
- An app left open in the background looks for a new version when you come back to
  it, and once an hour while it is open, not only when it starts.
- Italian: the merge message reads "tappe nuove 1" instead of "1 nuove".

## 2.1.0

A more compact stop, so more of the day fits on the screen.

- The way you get there (metro, train, plane, boat) moves to the left column, under the
  time and the pin number. The title starts at the edge and has the whole line.
- Labels like "Booking needed" sit above the title, small, and no longer push the links
  onto a second line.
- Skip and Edit move into a ⋯ menu under the tick. The links row keeps only Map and
  Directions, on one line. The menu works with the keyboard, closes with Escape or a tap
  outside, and opens upwards when there is no room below.

## 2.0.2

- "Save the file" works on Android. Chrome offers the share sheet but refuses to share
  `.json` files in it; the app took that refusal as a failure. It now downloads the file
  instead (to Downloads), and goes straight to the download for the rest of the session.

## 2.0.1

- The new icon now shows up after an update. Browsers keep icons by address, apart
  from the page, so the same address kept showing the 1.x icon in the tab and in the
  manifest. The published copy now gives the icons an address per version.

## 2.0.0

Trips can now change on the phone and travel between friends. The app is now called
**TIMP**, with a new icon: a station nameplate with the line's colours and the day's stops.

- **Add, edit, move and delete stops** from the app: a + button on each day and an
  Edit link on each stop. Paste what Google Maps shares, an address or coordinates:
  name, address and position are filled in.
- **Positions are looked up** from the address when they are missing: with Google's
  Geocoding API when the key allows it, with OpenStreetMap otherwise.
- **Android:** the app appears in the Share menu of Google Maps.
- **Versions**, with ids like Git's: every change makes one, shown on the Trips page.
- **Save and share the trip as a file** after a change; the Trips page reminds you
  until the latest version is saved.
- **Merge:** a file of the same trip that changed separately is joined with the one on
  the phone, the same way on every phone.
- New stop field `link`; new top-level field `version`, written by the app.
- A file edited by hand with its old version left in becomes a new version.

Breaking for people who host a copy: the browser database moves to version 2 (a new
store for versions); trips saved by 1.0 are upgraded on first start.

## 1.0.0

First release: offline day-by-day guide from a private trip file; folding descriptions,
done and skipped stops; metro, train, plane and boat icons; interactive map (Google
Maps or OpenStreetMap) and offline sketch; light and dark theme; English and Italian.
