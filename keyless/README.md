# keyless

A live camera that runs through a real H.264 encoder and decoder (WebCodecs) with the keyframes taken out, so motion keeps dragging the old picture.

- `index.html` is the whole app. Edit it, then run `node build.mjs` to regenerate `worker.js`.
- `worker.js` serves the page with a Content-Security-Policy that blocks every network request from it: nothing can be uploaded.

Deploy to Cloudflare from this folder:

    npx wrangler deploy

It goes live at `https://keyless.<your-subdomain>.workers.dev`. It needs Chrome, Edge or Safari 17+.
