# Where addresses are found

When you add a stop with an address, or ask for the positions of a day, the app looks for
the address by itself: with your Google Maps key first, if you gave one
([Google Maps](google-maps.md)); then with the services below, all free and without a key.
The official one of the address's country, or of its region, is asked first; those for
everywhere after it. A service that does not answer is skipped. Only the address or the
name is sent, from your phone, when you ask.

<!-- services -->
<!-- /services -->

## Adding a country or a region

A service is one file in `js/trip/places/services/`: the country (or its postal codes) it
covers, the address it is called at, how its answers are read, and a public address to try
it with. `js/trip/places/services/index.js` says the fields. It must be free, open to a web
page (CORS) and need no key: a key cannot be kept in a public app.

1. Write the file and add its line to `services/index.js`.
2. `node tools/check-places.mjs --fix`: the addresses the page may call, and the list above.
3. `node tools/check-places.mjs --record`: the service's own answer, kept for the tests.

## How an address says its town

The line of a day changes where the town does, and the town is in the address, written in a
way of its own in each country: "00184 Roma RM", "London SW1A 0AA", "Kamakura, Kanagawa
248-0016", "東京都墨田区押上1丁目". `js/trip/places/countries.js` says what is particular to a
country; `test/towns.json` has public addresses of each, as Google Maps writes them, with
their town. Every country of Europe and of East Asia is there, and some of the others.

What the search finds is written the same way (`writeAddress`): from the parts a service
answers, the town beside its postal code, never the service's own long line, which goes on
with the district and the region. Trips saved until 5.12 may have such lines: they are
recognised, and only confirm where the map says a stop is.

`test/days-out.json` has real places out of real cities, and `node test/days-out.test.mjs`
says how many days are drawn right, for each way their addresses may be written: run it before
and after a change to how a town is read or a stop placed.

To add one, or a way of writing it: its address and town in `test/towns.json`, then
`node --test test/towns.test.mjs`. When it is not read well, a line in `countries.js`.
