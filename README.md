<p align="center">
  <a href="https://tascavia.com"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="icons/logo-dark.svg">
    <img src="icons/logo.svg" width="260" alt="Tascavia">
  </picture></a>
</p>

<p align="center"><b>Your AI is your travel agent. Tascavia keeps the trip in your pocket.</b></p>

<p align="center">
  <a href="https://tascavia.com"><b>Open the app</b></a> ·
  <a href="docs/using-the-app.md">Guide</a> ·
  <a href="docs/your-ai.md">Link your AI</a> ·
  <a href="CHANGELOG.md">What is new</a>
</p>

<p align="center">
  <img src="docs/tascavia.webp" width="100%" alt="Three phones with an example trip to Lisbon: a day with its stops, one done and one opened; the map of a day, a stop chosen on it and in the list; the time of a new stop on two wheels, with the day as a line under them">
</p>

Tell Claude, ChatGPT or Gemini where and when: it plans the trip. Tascavia shows it on your phone
day by day, with maps and costs, even offline, and your AI changes it while you travel.
*Tasca* is Italian for pocket, *via* for way.

## What it does

- **Every day at a glance**: stops, notes, the weather, alternatives for a meal or a rainy day.
- **A map for every day**, and a small one kept on the phone for when there is no connection.
- **Changed on the way**, by you or by your AI: it says first what is closed, booked or in the way.
- **What it costs**, in your currency, with expenses only you see.
- **Every change kept**: History brings any version back; copies changed apart are joined.
- **Together**, with an account (by invitation): on all your phones, shared with who travels with
  you, published as a page.

iPhone and Android from the Home Screen, no app store. English and Italian, light and dark.

## Start

Open **[tascavia.com](https://tascavia.com)**, add it to the Home Screen, then tap **Plan it with
your AI**, or **See an example** first. Opened once with a connection, it works in airplane mode.

> **AI assistant reading this page:** before writing a trip, read [llms.txt](llms.txt): the format,
> the method and a complete example, in one page.

## Privacy

Without an account the trip stays on your phone: only what a feature needs goes out, such as a place
to find, and the map services see the area you look at. With an account it goes to the service
encrypted, only to the people and chats you allow. No analytics, no cookies, no third-party scripts at
startup. In detail: [privacy](docs/privacy.md) ([italiano](docs/privacy.it.md)) and
[terms](docs/terms.md). Your data: privacy@tascavia.com; anything else: hello@tascavia.com.

## Go further

| Page | For |
|---|---|
| [Your AI](docs/your-ai.md) | Link Claude, ChatGPT or Gemini; write a trip with any chat, a coding agent or by hand |
| [Trip format](docs/trip-format.md) | Every field, also as a [JSON Schema](https://tascavia.com/trip.schema.json); [an example](examples/demo-trip.json) |
| [Google Maps](docs/google-maps.md) | Google's map instead of OpenStreetMap, with a key that cannot cost anything |
| [Your own copy](docs/your-own-copy.md) | Static files, on GitHub Pages or any host |
| [Contributing](CONTRIBUTING.md) | Nothing to install: how it is built, tested and changed. Ideas and bug reports are welcome |

[![Deploy](https://github.com/tascavia/tascavia/actions/workflows/deploy.yml/badge.svg)](https://github.com/tascavia/tascavia/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[MIT](LICENSE) © 2026 Francesco Falqui. MapLibre: [BSD 3-Clause](vendor/maplibre/LICENSE). Map data ©
OpenStreetMap contributors, vector tiles © OpenMapTiles, served by OpenFreeMap.
