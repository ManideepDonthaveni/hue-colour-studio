# Hue colour studio

A free personal colour analysis app that runs entirely on your device. Upload a face photo, tap your cheek, hair and one eye, and Hue picks your seasonal palette (12-season system) and explains why each colour suits you.

- No AI service, no account, no cost. Photos never leave the device.
- Drapes each colour under your photo, compares best against worst, and draws an outfit in your colours for five occasions.
- Wardrobe check: photograph a garment, tap the fabric, and see whether it suits you.
- Save your palette on the device or download a palette card.
- Installs as an app (PWA) and works offline.

## Install

Open the GitHub Pages link on your phone or laptop, then:
- Android or Chrome/Edge on a laptop: press **Install app**, or use the browser menu and choose **Install** or **Add to Home screen**.
- iPhone (Safari): tap **Share**, then **Add to Home Screen**.

## Run locally

Open `index.html` in a browser, or serve the folder (`python3 -m http.server`) to test offline install.

## Files

- `engine.js`: colour sampling, white balance, lighting check, season matching and explanations
- `palettes.js`: the 12 seasonal palettes and face-shape notes
- `outfit.js`: the outfit illustration
- `app.js`: the interface
- `sw.js`, `manifest.webmanifest`: offline support and install
