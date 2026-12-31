import type { Feel } from "./lib/feel";
/**
 * "extend" is retired — heat changes are their own stream now (see HeatMark).
 * It stays in the union so roasts logged while it was a milestone still read
 * back; nothing writes it any more.
 */
export type MilestoneKey =
  | "preheat"
  | "charge"
  | "yellowing"
  | "browning"
  | "fc"
  | "fcEnds"
  | "sc"
  | "extend"
  | "cooling"
  | "drop";

export interface RoastEvent {
  /**
   * Seconds relative to charge. Charge is always 0 so development %, phase
   * balance and batch-to-batch comparison stay meaningful; a preheat tap is
   * therefore negative (e.g. -90 = machine on 90s before the beans went in).
   */
  t: number;
  dial?: number;
  fan?: string | null;
  watts: number; // value of the device metric (watts or temp)
  shade?: number; // index into SHADES, 0-4
  sound?: string; // one of SOUNDS
}

export type EventMap = Partial<Record<MilestoneKey, RoastEvent>>;

/**
 * A colour/sound reading taken at any moment during the roast, independent of
 * milestone taps — you watch the beans continuously, not only at checkpoints.
 * `t` is charge-relative like RoastEvent (negative during preheat).
 */
export interface Observation {
  t: number;
  shade?: number; // index into SHADES
  sound?: string; // one of SOUNDS
  smell?: string; // one of AROMAS
}

/**
 * Where the heat stood at some moment that wasn't a milestone — logged as often
 * as you like, whenever you move the dial or the meter.
 *
 * Milestones mark what the beans are doing; these mark what you are doing to
 * them, and they're what turns the curve from a handful of checkpoints into an
 * actual line. `t` is charge-relative, negative during preheat.
 */
export interface HeatMark {
  t: number;
  dial?: number;
  fan?: string | null;
  watts: number;
}

/** One green coffee in a blend. */
export interface BlendPart {
  beanId: string;
  beanName: string; // copied at roast time, like Roast.beanName
  origin?: string;
  process?: string;
  grams?: number; // on a roast
  pct?: number; // on a recipe, 0-100
}

export interface BlendRecipe {
  id: string; // "x" + creation ms
  name: string;
  parts: BlendPart[]; // pct set, sums to 100
  notes?: string;
  createdAt: number;
}

export interface TastingNote {
  id: string; // "t" + creation ms
  createdAt: number;
  restDays?: number; // from the roast's finishedAt; absent if that roast was deleted
  source: "voice" | "typed";
  text: string;
  flavors?: Record<string, number>; // same families as Bean.flavors
  rating?: number; // 1-5, cup rating, separate from the roast rating
  brewId?: string; // if tasted as a particular brew
}

/** "hot" is retired: it's what a hot brew was called before each brewer had its own. */
export type BrewMethod =
  | "cold-immersion"
  | "cold-drip"
  | "french-press"
  | "pour-over"
  | "aeropress"
  | "moka"
  | "espresso"
  | "hot"
  | "other";

export interface BrewInput {
  roastId: string;
  grams: number;
}

export interface Brew {
  id: string; // "w" + creation ms
  createdAt: number;
  method: BrewMethod;
  inputs: BrewInput[]; // one roast, or several for a post-roast blend
  grinder?: string;
  grind?: string; // free text, e.g. "coarse, 24"
  waterGrams: number; // ratio = sum(inputs.grams) : waterGrams, computed
  water?: string;
  steepStartAt?: number;
  steepHours?: number; // planned; actual = steepEndAt - steepStartAt
  steepEndAt?: number;
  steepTemp?: "fridge" | "room";
  filter?: string;
  yieldGrams?: number;
  serve?: { concentrate: number; water?: number; milk?: number; milkType?: string; ice?: boolean };
  rating?: number; // 1-5 cup rating
  flavors?: Record<string, number>;
  tastings?: TastingNote[];
  tags?: string[];
  notes?: string;
}

export interface RoastPlan {
  preheat?: { dial: number; sec: number };
  steps: { at: MilestoneKey | "time"; t?: number; dial: number; targetWatts?: number; fan?: string }[];
  targets: { yellowingT?: number; fcT?: number; devSec?: number; endT?: number; lossPct?: number; level?: string };
  change: string; // the one change vs last roast
  log: string[]; // what to record
}

export interface CoachNote {
  id: string; // "c" + creation ms
  createdAt: number;
  kind: "plan" | "review" | "tasting" | "brew";
  roastId?: string; // the roast it reviews, or the roast that used the plan
  beanId?: string;
  blendId?: string;
  inputRoastIds: string[]; // what the coach was shown
  model: string;
  skillsVersion: string;
  summary: string;
  plan?: RoastPlan;
  changes?: string[];
  followed?: boolean; // set when a roast started from this plan
}

export interface Roast {
  id: string;
  createdAt: number;
  beanId?: string;
  beanName: string;
  origin?: string;
  process?: string;
  beanDesc?: string;
  batch?: number;
  /**
   * What this batch was for, in your own words — "Christmas order", "gift for
   * Dad", "dialling in the new lot". Optional and usually empty: the batch
   * number is the identity, this is only for the handful that have a reason
   * behind them worth remembering a month later.
   */
  label?: string;
  greenWeight: number;
  roastedWeight?: number | null;
  roastLevel?: string;
  evenness?: number;
  rating?: number;
  notes?: string;
  /**
   * Quick flags for what happened, picked from ROAST_TAGS — not freeform.
   * A real journal's own notes went from 150-300 characters in its first ten
   * entries to under 50 (two of them blank) by its last ten, while taps on
   * other fields held steady the whole way through: typing fatigues, tapping
   * doesn't. These are the words those early notes actually used — scorched,
   * patchy, pulled early — turned into something Analytics can count instead
   * of something only a human rereading the notes can.
   */
  tags?: string[];
  flavors?: Record<string, number>; // family -> 0-5
  durationSec?: number;
  preheatSec?: number; // how long the machine warmed up before charge
  deviceName?: string;
  unit?: string;
  axis?: string;
  events: EventMap;
  observations?: Observation[];
  heatMarks?: HeatMark[];
  finishedAt?: number;
  /** The batch this one was paced against (the ghost), picked or automatic. */
  followedRoastId?: string;
  /** BlendRecipe.id, when the blend was saved as a recipe. */
  blendId?: string;
  /** Two or more parts make a blend; missing means single bean. Grams sum to greenWeight. */
  blend?: BlendPart[];
  tastings?: TastingNote[];
  /** CoachNote.id of the plan this roast followed. */
  planId?: string;
  /** The bag has left the counter: given away, or simply used up. */
  gone?: { at: number; how: "gifted" | "finished"; to?: string };
}

/**
 * A standing target — dial at a given milestone — as opposed to Ghost, which
 * paces against one specific past roast. Early roasts of a real journal spent
 * whole paragraphs of notes re-describing the same plan every time ("preheat
 * on 4, charge dropping to 3, browning up to 5") because there was nowhere to
 * save it as a thing; this is that thing.
 */
export interface RecipeStep {
  key: MilestoneKey;
  dial: number;
}

export interface Bean {
  id: string;
  name: string;
  origin?: string;
  region?: string;
  process?: string;
  desc?: string;
  /** Tasting profile lives with the bean, not the individual roast. */
  flavors?: Record<string, number>;
  /** Heat targets by milestone. Absent or empty = no standing recipe set. */
  recipe?: RecipeStep[];
}

export type MetricKind = "watts" | "tempF" | "tempC";
export type FanKind = "none" | "ohl" | "o123";

export interface Device {
  id: string;
  name: string;
  metric: MetricKind;
  heatMax: number; // 0 = no heat dial
  fan: FanKind;
  coolDefault: number; // seconds
  coolWatts?: number; // metric value to drop to when Cooling is tapped
  note?: string;
}

/** Frozen snapshot of the device profile a roast runs on. */
export interface DevSnap {
  id: string;
  name: string;
  label: string;
  unit: string;
  axis: string;
  steps: [number, number];
  heatMax: number;
  fanOpts: string[] | null;
  coolDefault: number;
  coolWatts: number | null;
}

export interface Ghost {
  batch: number;
  rating: number;
  events: EventMap;
  heatMarks?: HeatMark[];
  durationSec?: number;
}

export type ActiveStatus = "idle" | "preheating" | "roasting" | "cooling" | "done";

export interface ActiveRoast {
  id: string;
  createdAt: number;
  beanId?: string;
  beanName: string;
  origin?: string;
  process?: string;
  beanDesc?: string;
  greenWeight: number;
  batch: number;
  label?: string;
  ghost: Ghost | null;
  followedRoastId?: string;
  blendId?: string;
  blend?: BlendPart[];
  device: DevSnap;
  deviceName: string;
  unit: string;
  axis: string;
  status: ActiveStatus;
  startedAt: number | null; // wall-clock ms of charge; elapsed is always recomputed
  preheatAt: number | null; // wall-clock ms the machine was switched on
  dial: number;
  fan: string | null;
  watts: number;
  events: EventMap;
  observations: Observation[];
  heatMarks: HeatMark[];
  coolStartedAt: number | null;
  coolDuration: number;
  preheatSec?: number;
  /** Wall-clock ms of Drop — roast timing stops here. */
  droppedAt?: number | null;
}

export type WaterUnit = "cups" | "ml";

export type LockMode = "none" | "passkey" | "passcode";

export interface LockConfig {
  mode: LockMode;
  credentialId: string | null; // passkey credential id (base64url)
  passcodeHash: string | null; // PBKDF2 hash (base64)
  passcodeSalt: string | null;
  backupCode: string | null; // recovery, shown during onboarding
  autoLockMinutes: number; // re-lock after this long away; 0 = only on launch
}

export interface Profile {
  displayName: string;
  roastery: string;
  avatar: string | null; // data URL, resized on import — stays on device
  since: number | null; // journal start date
  /** Your bag: two of BAG_COLORS and one of BAG_PATTERNS. */
  bagColor?: string;
  /** The tin-tie and the pattern's second tone. */
  bagColor2?: string;
  bagPattern?: string;
}

export interface Settings {
  activeDeviceId: string;
  wishlist: string[];
  onboarded: boolean;
  published: Record<string, string>; // roastId -> token
  lock: string; // onboarding preference: "faceid" | "passcode" | "none"
  lastExportAt: number | null;
  profile: Profile;
  lockCfg: LockConfig;
  /** Absent on journals saved before haptics existed — read it as on. */
  haptics?: boolean;
  /** What a turn of the dial feels like. Absent reads as "crack". */
  feel?: Feel;
  /** How you measure brew water. Absent means cups. */
  waterUnit?: WaterUnit;
}

/** What the app writes. Version 1 is the same without the last three arrays. */
export interface ExportShape {
  v: 2;
  exportedAt: string;
  roasts: Roast[];
  beans: Bean[];
  devices: Device[];
  wishlist: string[];
  blends: BlendRecipe[];
  brews: Brew[];
  coachNotes: CoachNote[];
}

/**
 * A backup file of either version, once read. Beans and devices stay absent
 * when the file has none, because a restore then keeps the device's own.
 */
export interface ImportedJournal {
  roasts: Roast[];
  beans?: Bean[];
  devices?: Device[];
  wishlist: string[];
  blends: BlendRecipe[];
  brews: Brew[];
  coachNotes: CoachNote[];
}
