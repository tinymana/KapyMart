# Deploying Capy Mart

Two parts, both on free tiers: the website and game on GitHub Pages, and the small race room server on Render.

## 1. Website and game on GitHub Pages

`.github/workflows/pages.yml` tests, builds and publishes `dist/` (website at the root, game at `/play/`) on every push to `main`. Turn it on once in **Settings → Pages → Source: GitHub Actions**. The build uses relative URLs, so it works at `https://tinymana.github.io/KapyMart/` or on a custom domain (add a `site/CNAME` file with the domain).

## 2. Race room server (only needed for "Race at the same time")

Solo play and **Take turns** work without it. The server is a plain Node process that speaks WebSocket on `PORT` and answers `GET /healthz`.

**Render (free plan), using `render.yaml`:** render.com → New → Blueprint → pick this repo → Apply. That creates a service called `capymart-rooms`, so its address is normally `wss://capymart-rooms.onrender.com`, which `public/config.json` already points to. If Render gives it a different address, put that one in `public/config.json`. It sleeps after 15 idle minutes and wakes on the first connection (the first racer may wait up to a minute; the game says so). To redeploy it with every push, copy the service's Deploy Hook URL into a repository secret named `RENDER_DEPLOY_HOOK`.

The same settings by hand:

| Setting | Value |
| --- | --- |
| Build command | `npm ci && npm run build:server` |
| Start command | `npm run start:server` |
| Health check path | `/healthz` |
| Env `ALLOWED_ORIGINS` | `https://tinymana.github.io` (comma-separate more, e.g. a custom domain) |
| Env `TRUST_PROXY` | `1` |

Optional: `DNF_MS` changes how long a disconnected racer has to come back before their round counts as "didn't finish" (default 60000).

Rooms live in memory. A restart closes open rooms and players see a friendly "make a new room" message.

## 3. Pointing the game at the server

The game looks for the room server in this order: `?server=wss://…` in the page URL (handy for testing), `roomServerUrl` in `config.json` next to the game's `index.html` (editable after deploying, no rebuild), the `CAPYMART_ROOM_SERVER_URL` repository variable at build time, and `ws://<host>:8787` in `npm run dev`. With nothing reachable, "Race at the same time" shows a clear message and suggests Take turns.
