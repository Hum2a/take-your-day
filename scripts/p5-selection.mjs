/**
 * Curated mapping from Take Your Day UI slots → @hum2a/persona5-assets ids.
 * Only art under the Cloudflare 25 MiB per-file limit is listed.
 * Confidant Arcana → classic Persona 5 Confidant portrait.
 */

/** @typedef {{ slot: string, assetId: string, maxEdge: number, note?: string }} AssetPick */

/** @type {AssetPick[]} */
export const SELECTION = [
  // —— Arcana → Confidant portraits (classic P5 mapping) ——
  {
    slot: 'arcana.fool',
    assetId: 'art-persona-5-characters-igor-portraits-p5-igor-s-portrait',
    maxEdge: 512,
    note: 'Fool — Igor',
  },
  {
    slot: 'arcana.magician',
    assetId: 'art-persona-5-royal-characters-morgana-mona-portraits-p5r-portrait-morgana-smiling',
    maxEdge: 512,
    note: 'Magician — Morgana',
  },
  {
    slot: 'arcana.priestess',
    assetId: 'art-persona-5-royal-characters-makoto-niijima-queen-portraits-p5r-portrait-makoto-smiling',
    maxEdge: 512,
    note: 'Priestess — Makoto',
  },
  {
    slot: 'arcana.empress',
    assetId:
      'art-persona-5-characters-haru-okumura-noir-portraits-p5-portrait-of-haru-okumura-s-phantom-thief-outfit',
    maxEdge: 512,
    note: 'Empress — Haru',
  },
  {
    slot: 'arcana.emperor',
    assetId:
      'art-persona-5-characters-yusuke-kitagawa-fox-portraits-p5-portrait-of-yusuke-kitagawa-s-summer-school-uniform',
    maxEdge: 512,
    note: 'Emperor — Yusuke',
  },
  {
    slot: 'arcana.hierophant',
    assetId: 'art-persona-5-characters-sojiro-sakura-portraits-p5-sojiro-sakura-s-portrait',
    maxEdge: 512,
    note: 'Hierophant — Sojiro',
  },
  {
    slot: 'arcana.lovers',
    assetId: 'art-persona-5-characters-ann-takamaki-panther-portraits-p5-portrait-of-ann-smiling',
    maxEdge: 512,
    note: 'Lovers — Ann',
  },
  {
    slot: 'arcana.chariot',
    assetId: 'art-persona-5-royal-characters-ryuji-sakamoto-skull-portraits-p5r-portrait-ryuji',
    maxEdge: 512,
    note: 'Chariot — Ryuji',
  },
  {
    slot: 'arcana.justice',
    assetId: 'art-persona-5-royal-characters-goro-akechi-crow-portraits-p5r-portrait-akechi-smiling',
    maxEdge: 512,
    note: 'Justice — Akechi',
  },
  {
    slot: 'arcana.hermit',
    assetId: 'art-persona-5-characters-futaba-sakura-oracle-portraits-p5-portrait-of-futaba-smiling',
    maxEdge: 512,
    note: 'Hermit — Futaba',
  },
  {
    slot: 'arcana.fortune',
    assetId: 'art-persona-5-characters-chihaya-mifune-portraits-p5-portrait-of-chihaya-smiling',
    maxEdge: 512,
    note: 'Fortune — Chihaya',
  },
  {
    slot: 'arcana.strength',
    assetId: 'art-persona-5-characters-caroline-and-justine-portraits-p5-portrait-of-caroline-smiling',
    maxEdge: 512,
    note: 'Strength — Caroline',
  },
  {
    slot: 'arcana.hanged-man',
    assetId: 'art-persona-5-characters-munehisa-iwai-portraits-p5-portrait-of-munehisa-iwai',
    maxEdge: 512,
    note: 'Hanged Man — Iwai',
  },
  {
    slot: 'arcana.death',
    assetId: 'art-persona-5-characters-tae-takemi-portraits-p5-portrait-of-takemi-smiling',
    maxEdge: 512,
    note: 'Death — Takemi',
  },
  {
    slot: 'arcana.temperance',
    assetId: 'art-persona-5-characters-sadayo-kawakami-portraits-p5-portrait-of-kawakami-smiling',
    maxEdge: 512,
    note: 'Temperance — Kawakami',
  },
  {
    slot: 'arcana.devil',
    assetId: 'art-persona-5-characters-ichiko-ohya-portraits-p5-portrait-of-ohya-smiling',
    maxEdge: 512,
    note: 'Devil — Ohya',
  },
  {
    slot: 'arcana.tower',
    assetId: 'art-persona-5-characters-shinya-oda-portraits-p5-portrait-of-shinya-oda',
    maxEdge: 512,
    note: 'Tower — Shinya',
  },
  {
    slot: 'arcana.star',
    assetId: 'art-persona-5-characters-hifumi-togo-portraits-p5-portrait-of-hifumi-togo',
    maxEdge: 512,
    note: 'Star — Hifumi',
  },
  {
    slot: 'arcana.moon',
    assetId: 'art-persona-5-characters-yuuki-mishima-portraits-p5-portrait-of-mishima-smiling',
    maxEdge: 512,
    note: 'Moon — Mishima',
  },
  {
    slot: 'arcana.sun',
    assetId: 'art-persona-5-characters-toranosuke-yoshida-portraits-p5-portrait-of-toranosuke-yoshida',
    maxEdge: 512,
    note: 'Sun — Yoshida',
  },
  {
    slot: 'arcana.judgement',
    assetId: 'art-persona-5-royal-characters-sae-niijima-portraits-p5r-portrait-sae-winter-happy',
    maxEdge: 512,
    note: 'Judgement — Sae',
  },
  {
    slot: 'arcana.world',
    assetId: 'art-persona-5-characters-lavenza-portraits-p5-portrait-of-lavenza-smiling',
    maxEdge: 512,
    note: 'World — Lavenza',
  },

  // —— Screen / moment art ——
  {
    slot: 'ui.velvetBg',
    assetId: 'art-persona-5-key-visuals-and-promo-velvetaquarium',
    maxEdge: 1280,
    note: 'Velvet Room aquarium key art',
  },
  {
    slot: 'ui.velvetAttendant',
    assetId: 'art-persona-5-characters-caroline-and-justine-portraits-p5-portrait-of-justine-smiling',
    maxEdge: 512,
    note: 'Velvet attendant — Justine',
  },
  {
    slot: 'ui.mementosBg',
    assetId: 'art-persona-5-concept-art-and-artbook-mementos-concept-art-p5',
    maxEdge: 1280,
    note: 'Mementos concept art',
  },
  {
    slot: 'ui.onboarding',
    assetId: 'art-persona-5-key-visuals-and-promo-2-million-copies-soejima-art-persona-5',
    maxEdge: 1280,
    note: 'Onboarding / splash key art',
  },
  {
    slot: 'ui.rankUp',
    assetId: 'art-persona-5-key-visuals-and-promo-all-out-attack-p5',
    maxEdge: 1280,
    note: 'Stat / bond rank-up celebration',
  },
  {
    slot: 'ui.allOut',
    assetId:
      'art-persona-5-characters-joker-protagonist-all-out-and-finishing-touch-persona-5-all-out-attack-protagonist',
    maxEdge: 1280,
    note: 'All-Out Attack finisher',
  },
  {
    slot: 'ui.callingCard',
    assetId: 'art-spin-offs-persona-5-strikers-characters-akira-konoe-receiving-calling-card',
    maxEdge: 1280,
    note: 'Calling Card celebration header',
  },
  {
    slot: 'ui.empty',
    assetId: 'art-persona-5-key-visuals-and-promo-phantom-thieves-logo',
    maxEdge: 512,
    note: 'Empty-state mark',
  },
]

/** Cloudflare Workers static asset per-file limit. */
export const MAX_BYTES = 25 * 1024 * 1024

/** Arcana picker labels → slots (Hanged Man → hanged-man). */
export const ARCANA_TO_SLOT = {
  Fool: 'arcana.fool',
  Magician: 'arcana.magician',
  Priestess: 'arcana.priestess',
  Empress: 'arcana.empress',
  Emperor: 'arcana.emperor',
  Hierophant: 'arcana.hierophant',
  Lovers: 'arcana.lovers',
  Chariot: 'arcana.chariot',
  Justice: 'arcana.justice',
  Hermit: 'arcana.hermit',
  Fortune: 'arcana.fortune',
  Strength: 'arcana.strength',
  'Hanged Man': 'arcana.hanged-man',
  Death: 'arcana.death',
  Temperance: 'arcana.temperance',
  Devil: 'arcana.devil',
  Tower: 'arcana.tower',
  Star: 'arcana.star',
  Moon: 'arcana.moon',
  Sun: 'arcana.sun',
  Judgement: 'arcana.judgement',
  World: 'arcana.world',
}
