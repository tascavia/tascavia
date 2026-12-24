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
