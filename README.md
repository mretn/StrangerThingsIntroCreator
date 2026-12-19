# Stranger Things Intro Creator

Create your own Stranger Things opening animation and export the video — entirely in your browser, with no server-side rendering, no queue, and no payment.

![Stranger Things Intro Creator](./preview.png "Stranger Things Intro Creator")

## Live demo

https://strangerthingsintrocreator.kassellabs.io/

## Repository

https://github.com/mretn/StrangerThingsIntroCreator

## Prerequisites

- **Node.js** — v16 or newer (the project was originally developed on Node 8 but works on modern LTS)
- **npm** (bundled with Node) — or [yarn](https://yarnpkg.com/) if you prefer

No Python, no C++ build tools, no FFmpeg. Everything runs in the browser.

## Getting started

```bash
# Install dependencies
npm install

# Start the dev server (http://localhost:8080)
npm run dev

# Build for production (outputs to dist/)
npm run build

# Watch for changes during development
npm run watch

# Run lint + dev build + production build
npm test
```

## Serving the app

### Development

```bash
# Starts webpack-dev-server with hot reloading at http://localhost:8080
npm run dev
# or
npm start
```

### Production

```bash
# Builds static assets into dist/
npm run build
```

The `dist/` folder is a static site — serve it with any static file server. Examples:

```bash
# Using npx (no install needed)
npx serve dist

# Using Python 3
python3 -m http.server --directory dist 8080

# Using Node's http-server
npx http-server dist
```

Open `http://localhost:8080` (or whatever port your server uses) in the browser.

### GitHub Pages

This repo includes a GitHub Actions workflow (`.github/workflows/deploy.yml`) that builds and deploys to GitHub Pages automatically on every push to `master`. The build output (`dist/`) is published to the `gh-pages` branch.

To enable it:

1. Go to the repository on GitHub → **Settings** → **Pages**
2. Under **Build and deployment** → **Source**, select **GitHub Actions**
3. Push to `master` — the workflow will build and deploy automatically

Your site will be available at `https://mretn.github.io/StrangerThingsIntroCreator/`.

### Notes

- The app is a single-page application served from `index.html`. If you deploy to a platform that does client-side routing (e.g., GitHub Pages, Netlify, Vercel), make sure to redirect all routes to `index.html` so the hash-based navigation works.
- The compiled `styles/index.css` is checked into the repo and referenced from `index.html`, so no build step is required just to serve the CSS.

## Video export

The "Download" button now renders the video **locally in your browser** using the [MediaRecorder API](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder). The intro is drawn to a canvas and encoded to WebM (VP9) — no upload, no render queue, no Stripe payment, no email link.

### Browser support

| Browser | Export format | Notes |
|---|---|---|
| Chrome / Edge | WebM (VP9) | Works |
| Firefox | WebM (VP9) | Works |
| Safari 14+ | WebM (VP9) | Works |
| Safari < 14 | — | MediaRecorder not supported |
| Mobile browsers | — | MediaRecorder support varies |

Feature detection is used (not user-agent sniffing). If your browser doesn't support MediaRecorder, you'll see a message suggesting a modern browser.

## Project structure

```
index.html          # Main page (references compiled styles/index.css)
styles/index.scss   # Source SCSS (compiled to styles/index.css)
styles/index.css    # Compiled CSS (checked into the repo)
styles/_strangerintro.scss  # SCSS variables, mixins, intro styles
scripts/            # Application source
  index.js          # React app entry point
  exportVideo.js    # In-browser video export (MediaRecorder)
  downloadVideo.js  # Legacy remote API client (no longer used)
  makeTheStrangerIntro.jsx  # Intro DOM builder
  strangerScript.js   # Intro animation timing
  ...               # Other utilities
assets/             # Fonts, images, music
webpack.config.js   # Webpack 1 build config
.babelrc            # Babel 6 config
```

## License

MIT
