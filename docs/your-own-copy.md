# Your own copy

Tascavia is static files: any HTTPS host serves them.

- **On GitHub Pages**: fork the repository, set Settings → Pages → Source to GitHub Actions, run
  "Deploy".
- **Elsewhere**: `node tools/build.mjs --repo https://github.com/<you>/<repository>`, then upload
  `dist/`.

To try it on your computer, nothing to install: serve the folder with
`python3 -m http.server 4173`.

A copy works without an account and without the service. Short Google Maps links are read by a small
[link resolver](../worker/README.md), optional. Google's map, with a key: [google-maps.md](google-maps.md).
How the app is built, tested and changed: [CONTRIBUTING.md](../CONTRIBUTING.md).
