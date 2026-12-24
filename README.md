# Pasteup

A drag-and-drop design tool that runs in the browser: thumbnails, stream scenes, covers and infographics, downloaded as PNGs.

It is plain HTML, CSS and JavaScript. There is nothing to install or build.

## Run it on your computer

```bash
python3 -m http.server 8792
```

Then open http://localhost:8792.

## Deploy it

The live site is https://blackgirlbytes.github.io/pasteup/, served by GitHub Pages from the `main` branch. Push to `main` and it updates in a minute or two.

It also runs on any other static host. There is no build command, and the publish folder is this one.

## Make it yours

| To change | Edit |
| --- | --- |
| Canvas colors, fonts, patterns, portraits and props | `theme.js` |
| The app's own colors and layout | `styles.css` (dark and light are the two blocks at the top) |
| The app name | `index.html` |
| Templates | `app.js` (`TEMPLATES`), `data.js`, `kits.js`, `extras.js`, `soft.js` |
| Portraits, props and the app logo | the files in `art/` |

If you change a font, load it in `index.html` and name it in `theme.js`.

## Good to know

The app opens in dark mode. The sun button in the top bar switches to light (on phones it's in the Download menu), and each browser remembers the choice. Designs look the same in both.

Designs, uploads and the brand name and logo are saved in each visitor's own browser. There are no accounts, so designs don't follow people between devices, and clearing browser data deletes them.
