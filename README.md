# Capy Mart

A Capy Club browser game: be the cashier at the island's little supermarket. **Scan it. Ring it. Race it!** Built for a parent and kid playing on an iPhone and an iPad side by side, and it works on any phone, tablet or computer.

- **Scan** packaged groceries by tapping them on the belt.
- **Type the produce code** (real grocery PLU codes: bananas are 4011) for fruit and veggies on the scale, and **count** the ones sold by the piece.
- Press **TOTAL**, then take the payment: **cash** (count the change out of the drawer) or **card** (put it in the reader, give the cash back they ask for, wait for their PIN).
- Hand over the **receipt**. Done!

Website: `site/` (landing page with how to play, levels, shoppers, the produce code list, roadmap and dev notes). `npm run build` puts the website at `dist/` and the game at `dist/play/`. Live at https://tinymana.github.io/KapyMart/ once GitHub Pages is on (see [docs/DEPLOY.md](docs/DEPLOY.md)).

## Ways to play

| Mode | What it is |
| --- | --- |
| **Open Shop → Practice** | No clock. A friendly tip after every slip. |
| **Open Shop → Beat the Clock** | Three customers in a row; best time saved per level on the device. |
| **Multiplayer → Take turns** | One device, 2–4 players passing it around. Same customer for everyone; fastest checkout wins the round. |
| **Multiplayer → Race at the same time** | Everyone on their own device, joined with a 4-letter room code. A shared 3-2-1 countdown, live progress bars for everyone, fastest checkout wins. |

Races are 1 round, best of 3 or best of 5. **Each player picks their own level**, so a grown-up on Hard can race a kid on Easy. Slips add seconds: a wrong produce code or count (+2s), TOTAL with items still on the belt (+1s), the wrong payment type or cash back (+2s), the wrong change (+3s).

## Levels

| Level | Items | Money | Codes | Change |
| --- | --- | --- | --- | --- |
| Little Helper (Easy) | 3–4 | Whole dollars, no coins | On the sticker | Register shows it |
| Cashier (Normal) | 5–7 | Dollars and cents, fruit by the pound | On the sticker | Register shows it |
| Head Cashier (Hard) | 7–9 | Dollars and cents | Blank sticker: look it up in the code book | Work it out yourself |

## Run it locally

Needs Node 20+.

```bash
npm install
npm run dev:all        # game on http://localhost:5173 and race rooms on ws://localhost:8787
```

**iPhone + iPad on your Wi-Fi:** `npm run dev:all` listens on your network. Open `http://<your-computer's-LAN-IP>:5173` on both devices; in dev mode the game finds the room server on port 8787 of the same host.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev:all` | Vite dev server + race room server with reload |
| `npm run build` | Typecheck, build the game into `dist/play/` and copy the website into `dist/` |
| `npm run preview` | Serve the built website and game |
| `npm run build:server` / `npm run start:server` | Bundle and run the room server |
| `npm test` | Unit and integration tests (Vitest): checkout rules, customers, rooms, real sockets |
| `npm run test:e2e` | Browser tests (Playwright): every level, Beat the Clock, take turns, a two-device race, layouts on 5 screen sizes, the website. Run `npm run build && npm run build:server` first; set `PW_CHROME_PATH` to an installed Chrome or run `npx playwright install chromium` |
| `npm run check` | Typecheck, unit tests, both builds |
| `python3 scripts/prepare-art.py` | Rebuild images from `art/source/` |
| `SITE_SHOTS=1 npx playwright test site-shots` then `python3 scripts/site-shots.py` | Retake the website's screenshots from the real game |

Add an entry to the top of `site/devnotes.json` with every player-facing update; the website reads it.

## How it fits together

```
shared/   catalog (groceries, PLU codes, shoppers), money, seeded customers, the checkout reducer, race protocol
src/      browser app: screens (app.ts), the checkout screen (register.ts), SVG art kit, sound, WebSocket client
server/   Node WebSocket race rooms: rooms.ts is the logic, index.ts the transport
site/     the public website (plain HTML/CSS/JS)
tests/    Vitest   ·   e2e/   Playwright
```

A race is fair because nothing about the customer travels over the network: the server hands every racer the same **seed**, and each device builds the identical cart and payment from it (`makeCustomer(seed, level)`). Each device times its own checkout from GO to receipt and reports it with its slips; the server keeps the room, the score and the rounds. A racer who drops keeps playing offline, and their finish time is re-sent when they reconnect. Rooms have 4-letter codes with no I, L or O, no accounts and no chat.

Music: three ElevenLabs Music tracks (title theme, menus, checkout race) in `public/music/`. Art, sound and music credits: [docs/ASSETS.md](docs/ASSETS.md).
