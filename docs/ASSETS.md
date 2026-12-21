# Art and audio

## Art (supplied by Tiny Mana Studios, in `art/source/`)

| Source | Used for |
| --- | --- |
| `start-screen-concept.png` | Title backdrop (left part, without the painted logo and buttons), the Capy, Hibi and Pip portraits |
| `logo-transparent.png` | Logo in the game and on the website, home-screen icons |
| `promo-storefront.png` | Menu and lobby backdrop, website "Play on your own" |
| `promo-checkout.png` | Checkout backdrop, website hero and social preview, the Coco and Sunny portraits |
| `promo-watermelon.png` | Results and champion backdrop, website closing banner |

`python3 scripts/prepare-art.py` turns these into `public/assets/` and `site/assets/`. Dottie, Shelly and Bun-Bun are the Capy Café regulars (copied from that game).

Everything else (groceries, bills and coins, card, card reader, receipt, barcode, stickers) is drawn in code in `src/art.ts`, in the same faceted, purple-outlined style. `npx tsx scripts/export-art.ts` exports the produce drawings for the website.

## Sound

`public/sfx/` holds a few Capy Club recordings shared with Capy Café (tap, oops, register, coins, customer, bell, win, player joined). The scanner beep, keypad, coins, bills, cash drawer and card reader sounds are synthesized in `src/audio.ts`. Any recording dropped into `public/sfx/` with a matching name and listed in `FILES` in `src/audio.ts` replaces its synthesized stand-in.

### Wish list for ElevenLabs sound effects

| Name | Prompt idea |
| --- | --- |
| `scan` | Supermarket barcode scanner beep, single short bright beep |
| `scale` | Soft thunk of fruit placed on a metal produce scale, then a small electronic chirp |
| `drawer` | Cash register drawer sliding open with a bell ding |
| `bill` | Single paper bill being snapped and placed down |
| `coin` | One coin dropped onto a counter, short clink |
| `card` | Plastic card sliding into a card reader slot, then a click |
| `approved` | Card terminal approval chime, two friendly rising tones |
| `receipt` | Receipt printer whirring for one second and a paper tear |
| `countdown` | Arcade countdown beep for 3-2-1, and a bigger GO horn |

### Music

Three instrumental tracks made with ElevenLabs Music (model `eleven_music_v2_5`, 90 seconds each) on the "Capy Mart music" flow in the studio's ElevenLabs workspace, then loudness-matched with ffmpeg (`loudnorm` to -16 LUFS, short fade in and out so they loop smoothly) into `public/music/`:

| File | Plays on | Prompt |
| --- | --- | --- |
| `theme.mp3` | Title screen | Bright, cheerful tropical pop: steel drums and ukulele trading a catchy melody, marimba, bouncy bass, light hand percussion, ~112 bpm |
| `lobby.mp3` | Menus, race rooms, results, Practice | Relaxed island lounge: nylon guitar, ukulele, vibraphone, light bossa nova groove, ~96 bpm |
| `checkout.mp3` | Countdowns, races and Beat the Clock | Upbeat game-show tropical funk: driving drums, slap bass, steel drum and marimba riffs, brass stabs, cowbell, ~128 bpm |

`src/music.ts` cross-fades between them. Players switch music off with the 🎵 button during a checkout or in Settings (remembered on the device).
