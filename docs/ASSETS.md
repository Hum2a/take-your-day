# Licensed Persona 5 art

Optional official artwork from Humza's privately licensed
[`@hum2a/persona5-assets`](https://www.npmjs.com/package/@hum2a/persona5-assets)
package (code + manifest only on npm; files live behind a licence-gated Worker at
[p5.humza.website](https://p5.humza.website)).

> **Hard rules:** never commit images, models, zips, or the licence key.
> Never print `P5_ASSETS_KEY`. Without the key the app stays art-free.

## How it works

1. Set `P5_ASSETS_KEY` (env, `.env`, or `.env.local` — never commit).
2. `npm run assets` / `predev` / `prebuild` downloads a curated set into
   a raw cache under `node_modules/.cache/p5-raw/` (never served),
   resizes to WebP in gitignored `public/p5/opt/`, and regenerates
   `src/lib/p5AssetIndex.generated.ts`.
3. Without the key the script exits 0, **deletes** `public/p5/`, and
   every slot stays `null` — so a prior keyed build cannot leave stale
   files in `dist/`.
4. Art is shown only on the **Persona 5** theme (`src/lib/p5Art.ts`).
   Persona 3 / Persona 4 keep the original chrome.

Deploy passes `secrets.P5_ASSETS_KEY` into the build step. The optimised
WebPs then ship with Humza’s personal Worker (same as any other static
asset under `dist/`). The service worker (`take-your-day-v3`) never
caches `/p5/`. Raw originals never enter `public/` or `dist/`.

All artwork is (c) ATLUS / SEGA / P-Studio. Personal, non-commercial use
only. Do not commit the images or the licence key; do not redistribute
the package files beyond this personal deployment.

## Counts

| Group | Slots | UI |
| --- | ---: | --- |
| Arcana portraits | 22 | Confidant cards + bond rank-up |
| Velvet | 2 | Aquarium backdrop + Justine attendant |
| Mementos | 1 | Tab backdrop + floor-clear banner |
| Celebrations | 5 | Rank-up, All-Out Attack, Calling Card clear, onboarding, empty mark |
| **Total** | **30** | Curated in `scripts/p5-selection.mjs` |

## Slot → UI → asset

| Slot | UI surface | Classic mapping / note | Manifest id |
| --- | --- | --- | --- |
| `arcana.fool` | Confidant card / bond rank-up | Fool — Igor | `…igor…p5-igor-s-portrait` |
| `arcana.magician` | Confidant card / bond rank-up | Magician — Morgana | `…morgana…p5r-portrait-morgana-smiling` |
| `arcana.priestess` | Confidant card / bond rank-up | Priestess — Makoto | `…makoto…p5r-portrait-makoto-smiling` |
| `arcana.empress` | Confidant card / bond rank-up | Empress — Haru | `…haru…phantom-thief-outfit` |
| `arcana.emperor` | Confidant card / bond rank-up | Emperor — Yusuke | `…yusuke…summer-school-uniform` |
| `arcana.hierophant` | Confidant card / bond rank-up | Hierophant — Sojiro | `…sojiro…sakura-s-portrait` |
| `arcana.lovers` | Confidant card / bond rank-up | Lovers — Ann | `…ann…portrait-of-ann-smiling` |
| `arcana.chariot` | Confidant card / bond rank-up | Chariot — Ryuji | `…ryuji…p5r-portrait-ryuji` |
| `arcana.justice` | Confidant card / bond rank-up | Justice — Akechi | `…akechi…p5r-portrait-akechi-smiling` |
| `arcana.hermit` | Confidant card / bond rank-up | Hermit — Futaba | `…futaba…portrait-of-futaba-smiling` |
| `arcana.fortune` | Confidant card / bond rank-up | Fortune — Chihaya | `…chihaya…portrait-of-chihaya-smiling` |
| `arcana.strength` | Confidant card / bond rank-up | Strength — Caroline | `…caroline…portrait-of-caroline-smiling` |
| `arcana.hanged-man` | Confidant card / bond rank-up | Hanged Man — Iwai | `…iwai…portrait-of-munehisa-iwai` |
| `arcana.death` | Confidant card / bond rank-up | Death — Takemi | `…takemi…portrait-of-takemi-smiling` |
| `arcana.temperance` | Confidant card / bond rank-up | Temperance — Kawakami | `…kawakami…portrait-of-kawakami-smiling` |
| `arcana.devil` | Confidant card / bond rank-up | Devil — Ohya | `…ohya…portrait-of-ohya-smiling` |
| `arcana.tower` | Confidant card / bond rank-up | Tower — Shinya | `…shinya…portrait-of-shinya-oda` |
| `arcana.star` | Confidant card / bond rank-up | Star — Hifumi | `…hifumi…portrait-of-hifumi-togo` |
| `arcana.moon` | Confidant card / bond rank-up | Moon — Mishima | `…mishima…portrait-of-mishima-smiling` |
| `arcana.sun` | Confidant card / bond rank-up | Sun — Yoshida | `…yoshida…portrait-of-toranosuke-yoshida` |
| `arcana.judgement` | Confidant card / bond rank-up | Judgement — Sae | `…sae…p5r-portrait-sae-winter-happy` |
| `arcana.world` | Confidant card / bond rank-up | World — Lavenza | `…lavenza…portrait-of-lavenza-smiling` |
| `ui.velvetBg` | Velvet Room backdrop | Velvet aquarium key art | `…velvetaquarium` |
| `ui.velvetAttendant` | Velvet quote card | Justine smiling | `…justine…portrait-of-justine-smiling` |
| `ui.mementosBg` | Mementos tab + floor-clear | Mementos concept art | `…mementos-concept-art-p5` |
| `ui.onboarding` | First-run tour splash | 2M-copies Soejima key art | `…2-million-copies-soejima-art-persona-5` |
| `ui.rankUp` | Stat rank-up overlay | All-Out Attack promo | `…all-out-attack-p5` |
| `ui.allOut` | All-Out Attack finisher | Joker All-Out Attack | `…all-out-attack-protagonist` |
| `ui.callingCard` | Target-cleared Calling Card | Konoe receiving card | `…akira-konoe-receiving-calling-card` |
| `ui.empty` | Empty Confidants state | Phantom Thieves logo mark | `…phantom-thieves-logo` |

Full ids live in `scripts/p5-selection.mjs`. Unknown Arcana (free text) get
no portrait and keep the typographic Arcana watermark.

## Code map

| File | Role |
| --- | --- |
| `scripts/p5-selection.mjs` | Curated 30-asset selection |
| `scripts/p5-assets.mjs` | Download, resize, index generation |
| `src/lib/p5Art.ts` | Resolve slots (Persona 5 theme only) |
| `src/lib/p5AssetIndex.generated.ts` | Regenerated paths / nulls |
| `src/components/P5Art.tsx` | Image / backdrop with original-UI fallback |
