/**
 * What the journal knows about a place, beyond your own roasts there.
 *
 * Hand-written and bundled with the app — not fetched. A live lookup would
 * mean this breaks the day you're roasting somewhere with no signal, and an
 * AI-generated "fact" about a coffee origin risks being confidently wrong in
 * a way a journal shouldn't be. This is the same reliability as everything
 * else here: it's just a small reference you already own.
 *
 * Keyed lowercase to match how origin is already compared everywhere else in
 * the app (Passport, originStamps). Covers every origin that can currently
 * appear on a stamp: the five earned so far, and GHOST_ORIGINS.
 */
export interface OriginLore {
  /** The one-line "why it tastes like that" hook. */
  hook: string;
  /** Two or three further notes — geography, process, what it's known for. */
  notes: string[];
}

export const ORIGIN_LORE: Record<string, OriginLore> = {
  "costa rica": {
    hook: "Arabica only — it's been the law since the 1980s, no lower-grade robusta allowed in the ground.",
    notes: [
      "Volcanic soil from Poás and Irazú, with enough farms above 1,200m to earn the official \"Strictly Hard Bean\" grade.",
      "Honey processing — pulped but left to dry with some fruit still on the parchment — was popularized here before it spread elsewhere.",
    ],
  },
  colombia: {
    hook: "Grown almost entirely on small family farms, not large estates — three separate Andean mountain ranges' worth of microclimate.",
    notes: [
      "Washed processing is close to the default here, which is part of why Colombian coffee reads so clean and balanced.",
      "Caturra and the disease-resistant Castillo varietal, bred specifically for Colombia's conditions, do most of the work.",
    ],
  },
  guatemala: {
    hook: "Eight officially recognized growing regions, each shaped by a different volcano.",
    notes: [
      "Antigua, the best-known of them, sits in a valley ringed by three volcanoes whose ash has been feeding the soil for centuries.",
      "Historically a Bourbon-varietal country, often landing chocolatey and spiced in the cup.",
    ],
  },
  brazil: {
    hook: "The largest coffee producer on Earth by a wide margin — and one of the only origins flat enough to harvest by machine.",
    notes: [
      "Lower, gentler terrain than most origins, which is exactly what makes mechanized harvesting possible at that scale.",
      "Natural (dry) processing dominates, which is a lot of where the low acidity and nutty, chocolatey weight comes from.",
    ],
  },
  ethiopia: {
    hook: "Coffee is native here — this is the one origin where it wasn't planted, it was already growing wild.",
    notes: [
      "The word \"coffee\" is widely thought to trace back to Kaffa, a forested region in the south where wild arabica still grows.",
      "More genetic diversity in Ethiopian heirloom coffee than the rest of the world's cultivated varietals put together — thousands of untamed strains, not a handful of breeds.",
      "Many farms are still forest- or garden-grown among other crops rather than planted in rows.",
    ],
  },
  indonesia: {
    hook: "Wet-hulled processing, done nowhere else at this scale, is the whole reason it tastes the way it does.",
    notes: [
      "Giling Basah strips the parchment while the bean is still wet instead of after drying — heavier body, lower acidity, that earthy, herbal signature.",
      "Sumatra, Java and Sulawesi are the three islands actually behind most of what reaches a cup.",
    ],
  },
  yemen: {
    hook: "One of the oldest coffee-growing countries there is — it's where coffee left Ethiopia and started becoming a trade.",
    notes: [
      "\"Mocha\" is a Yemeni port city — the word is literally a place name before it was ever a flavor.",
      "Terraced farming on steep, arid mountainsides, with small, old, often ungrafted trees and very low yields per tree.",
    ],
  },
  rwanda: {
    hook: "High-altitude volcanic soil in the Albertine Rift, the same highland chain as its neighbor Burundi.",
    notes: [
      "Fully washed processing is close to universal here, which tends toward bright, tea-like, red-fruited cups.",
      "The coffee sector was deliberately rebuilt as a national priority after 1994, with real investment in washing-station infrastructure since.",
    ],
  },
  honduras: {
    hook: "Mountainous terrain much like Guatemala next door, but only recognized for specialty-grade quality in the last couple decades.",
    notes: [
      "Overwhelmingly smallholder farms rather than estates.",
      "Copán and Marcala are two of the regions increasingly singled out by name rather than just \"Honduras\" on a bag.",
    ],
  },
  peru: {
    hook: "High Andean altitude and a lot of organic, cooperative-grown coffee — historically under-recognized next to its neighbors.",
    notes: [
      "A large share of Peru's export coffee carries organic or fair-trade certification, more than most origins.",
      "Tends toward a clean, mild cup rather than a loud one.",
    ],
  },
  panama: {
    hook: "Home of Geisha — the varietal that rewrote what a specialty auction lot could sell for.",
    notes: [
      "Boquete and Volcán, both in the shadow of Volcán Barú, are the names to know.",
      "Geisha itself actually originated in Ethiopia; Panama is where it was replanted at altitude and turned out to taste like jasmine and bergamot.",
    ],
  },
  burundi: {
    hook: "Same volcanic highland chain as Rwanda, grown almost entirely on tiny family plots — sometimes just a few trees per household.",
    notes: [
      "Fully washed, bright, and often citrus or red-fruited — close cousins to Rwandan lots in style.",
      "The industry here is still rebuilding its processing infrastructure, so lot quality varies more than in more established origins.",
    ],
  },
};

/**
 * Left to right, roughly true to real-world longitude — Americas, then
 * Africa and the Horn, then Asia-Pacific. Not a projection, just an honest
 * ordering within each region: Guatemala really is west of Honduras,
 * Ethiopia really does sit east of Rwanda. Covers every origin
 * GHOST_ORIGINS or an earned stamp can produce.
 */
export const COFFEE_BELT_REGIONS: { label: string; origins: string[] }[] = [
  { label: "AMERICAS", origins: ["Guatemala", "Honduras", "Costa Rica", "Panama", "Peru", "Colombia", "Brazil"] },
  { label: "AFRICA", origins: ["Burundi", "Rwanda", "Ethiopia", "Yemen"] },
  { label: "ASIA", origins: ["Indonesia"] },
];
