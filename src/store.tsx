import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  DEFAULT_SETTINGS,
  deleteBean as dbDeleteBean,
  deleteBrew as dbDeleteBrew,
  deleteRoast as dbDeleteRoast,
  deleteDevice as dbDeleteDevice,
  loadAll,
  replaceJournal,
  saveActive,
  saveBean,
  saveBrew as dbSaveBrew,
  saveDevice,
  saveRoast,
  saveRoasts,
  saveSettings,
} from "./db";
import { FANS, METRICS, MS } from "./lib/constants";
import { buildExport, readExport } from "./lib/journal";
import type { CurveView, PageName } from "./lib/book";
import { NO_FILTER } from "./lib/shelf";
import type { BeanFilter } from "./lib/shelf";
import { haptic, setHapticsEnabled } from "./lib/haptics";
import { popped, pushed } from "./lib/nav";
import type { Crumb, NavState } from "./lib/nav";
import type { Feel } from "./lib/feel";
import type { Haptic } from "./lib/haptics";
import { createPasskey, generateBackupCode, hashPasscode, randomSalt, safeEqual } from "./lib/lock";
import type {
  ActiveRoast,
  Bean,
  BlendRecipe,
  Brew,
  CoachNote,
  Device,
  DevSnap,
  ImportedJournal,
  MilestoneKey,
  Profile,
  Roast,
  Settings,
  WaterUnit,
} from "./types";

export type Screen =
  | "onboard"
  | "home"
  | "bags"
  | "learn"
  | "setup"
  | "live"
  | "post"
  | "detail"
  | "passport"
  | "analytics"
  | "devices"
  | "device"
  | "share"
  | "profile"
  | "beans"
  | "bean"
  | "roastEdit"
  | "brews"
  | "brew"
  | "brewEdit";

export interface AppState extends NavState {
  loaded: boolean;
  locked: boolean;
  q: string;
  /** Which half of the Bags place is showing, and how the bean half is organised. */
  shelf: "beans" | "log";
  beanFilter: BeanFilter;
  beanOpen: string | null;
  /** Which bags are lined up on the counter, and the one picked up. */
  counter: "out" | "brewed" | "gifted";
  bagId: string | null;
  /** The page the passport is open at. */
  page: PageName;
  /** What the Curves page is showing. */
  curves: CurveView;
  /** What the roaster is set up for: null means whatever you'd most likely roast. */
  hopperBean: string | null;
  hopperGreen: string | null;
  hopperFollow: string | null;
  /** Roast log filters. Kept here so they're still on when you come back. */
  logBean: string | null;
  /** Minimum stars, 0 = any. */
  logRating: number;
  logLevel: string | null;
  roasts: Roast[];
  beans: Bean[];
  devices: Device[];
  blends: BlendRecipe[];
  brews: Brew[];
  coachNotes: CoachNote[];
  settings: Settings;
  active: ActiveRoast | null;
  draft: Device | null;
  beanDraft: Bean | null;
  roastDraft: Roast | null;
  brewDraft: Brew | null;
  /** The panel a brew should open with, when you came to do that one thing. */
  brewOpen: "finish" | "taste" | null;
  pendingImport: ImportedJournal | null;
  ghostOn: boolean;
  toast: string;
  // onboarding
  obStep: number;
  obScan: Record<string, "busy" | "done" | undefined>;
  obLock: string;
  // new-roast form
  setupMode: "pick" | "new";
  setupBeanId: string | null;
  /** Which past roast to follow this time; null = best-rated automatically. */
  followId: string | null;
  setupName: string;
  setupOrigin: string;
  setupProcess: string;
  setupDesc: string;
  /** Flavour set while creating the profile, folded onto the new bean. */
  setupFlavors: Record<string, number>;
  setupGreen: string;
  setupBatch: number | null;
  /** Optional name for this one batch — see Roast.label. */
  setupLabel: string;
  // finish-roast form
  postWeight: string;
  postLevel: string;
  postEven: number;
  postNotes: string;
  postRating: number;
  postTags: string[];
}

/**
 * Beans are actually in the machine — the app must not put a lock screen in
 * front of the milestone rail. Applies on launch and to auto-lock alike.
 */
function roastInProgress(a: ActiveRoast | null): boolean {
  return !!a && (a.status === "preheating" || a.status === "roasting" || a.status === "cooling");
}

/**
 * Milestones that feel unlike the rest. Everything absent from this map gets
 * the plain `mark`, which is the point: yellowing and browning should feel
 * identical so the three that aren't stand out through the fingertips.
 */
const MILESTONE_HAPTIC: Partial<Record<MilestoneKey, Haptic>> = {
  charge: "charge",
  fc: "crack",
  drop: "drop",
};

/** Where Back leads when the screens in between are used up. */
const HOME: Crumb = { screen: "home", y: 0, detailId: null, compareId: null, brewId: null, shareKind: null, shareId: null };

const initialState: AppState = {
  loaded: false,
  locked: false,
  screen: "home",
  trail: [],
  openAt: 0,
  q: "",
  shelf: "beans",
  beanFilter: NO_FILTER,
  beanOpen: null,
  counter: "out",
  bagId: null,
  page: "Now",
  curves: { mode: "typical", bean: null, picked: [] },
  hopperBean: null,
  hopperGreen: null,
  hopperFollow: null,
  logBean: null,
  logRating: 0,
  logLevel: null,
  detailId: null,
  roasts: [],
  beans: [],
  devices: [],
  blends: [],
  brews: [],
  coachNotes: [],
  settings: DEFAULT_SETTINGS,
  active: null,
  draft: null,
  beanDraft: null,
  roastDraft: null,
  brewDraft: null,
  brewId: null,
  brewOpen: null,
  pendingImport: null,
  ghostOn: true,
  compareId: null,
  shareKind: null,
  shareId: null,
  toast: "",
  obStep: 0,
  obScan: {},
  obLock: "faceid",
  setupMode: "pick",
  setupBeanId: null,
  followId: null,
  setupName: "",
  setupOrigin: "",
  setupProcess: "",
  setupDesc: "",
  setupFlavors: {},
  setupGreen: "",
  setupBatch: null,
  setupLabel: "",
  postWeight: "",
  postLevel: "",
  postEven: 0,
  postNotes: "",
  postRating: 0,
  postTags: [],
};

export interface Store {
  st: AppState;
  /** Naming a new `screen` opens it on top of this one, or on its own if it's a place. */
  set: (patch: Partial<AppState>) => void;
  /** Back to where you came from, as you left it. */
  back: (patch?: Partial<AppState>) => void;
  /** Open the new-roast form, filled in from a past roast if there is one to repeat. */
  startRoast: (from?: { roast?: Roast; beanId?: string }) => void;
  flash: (msg: string) => void;
  dev: (id?: string) => Device;
  devSnap: (d: Device) => DevSnap;
  nextBatch: () => number;
  tap: (key: MilestoneKey) => void;
  patchA: (p: Partial<ActiveRoast>) => void;
  addObservation: (patch: { shade?: number; sound?: string; smell?: string }) => void;
  undoObservation: () => void;
  addHeatMark: () => void;
  undoHeatMark: () => void;
  /** Move the heat dial and log it, with the reading that dial usually gives. */
  turnHeat: (dial: number, watts: number | null) => void;
  /** Take back the last milestone, for a few seconds after it lands. */
  undoTap: () => void;
  /** Beans to the machine, from the form or from a set-up named here. */
  beginRoast: (setup?: Partial<AppState>) => void;
  savePost: () => void;
  discardActive: () => void;
  setHaptics: (on: boolean) => void;
  setFeel: (feel: Feel) => void;
  saveDraft: () => void;
  deleteDraft: () => void;
  saveBeanDraft: () => void;
  deleteBeanDraft: () => void;
  saveRoastDraft: () => void;
  deleteRoastDraft: () => void;
  /** Add a brew or replace the one with its id. */
  saveBrew: (b: Brew, toast: string) => void;
  /** Take a bag off the counter, or with null put it back. */
  setGone: (roastId: string, gone: Roast["gone"] | null) => void;
  setWaterUnit: (u: WaterUnit) => void;
  deleteBrew: (id: string) => void;
  setBeanFlavors: (beanId: string, flavors: Record<string, number>) => void;
  useDevice: (id: string) => void;
  toggleWishlist: (origin: string) => void;
  togglePublish: (roastId: string) => void;
  finishOnboarding: (toast?: string) => void;
  exportJournal: () => void;
  importJournal: (file: File) => void;
  confirmImport: () => void;
  cancelImport: () => void;
  savedAt: number | null;
  // profile + lock
  saveProfile: (p: Partial<Profile>) => void;
  unlock: () => void;
  lockNow: () => void;
  enablePasskeyLock: () => Promise<boolean>;
  enablePasscodeLock: (code: string) => Promise<boolean>;
  disableLock: () => void;
  checkPasscode: (code: string) => Promise<boolean>;
  setAutoLockMinutes: (m: number) => void;
  ensureBackupCode: () => string;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside provider");
  return s;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<AppState>(initialState);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const ref = useRef(st);
  ref.current = st;
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  const backupGuard = useRef<string | null>(null);
  /** The heat mark the last turn of the dial made, while it can still be corrected. */
  const turnMark = useRef<{ t: number; until: number } | null>(null);
  /** The roast as it stood before the last milestone. */
  const beforeTap = useRef<ActiveRoast | null>(null);

  useEffect(() => {
    loadAll().then((d) => {
      setHapticsEnabled(d.settings.haptics !== false);
      setSt((s) => ({
        ...s,
        loaded: true,
        // Reloading mid-roast must not strand the user behind the lock screen.
        locked: d.settings.lockCfg.mode !== "none" && !roastInProgress(d.active),
        roasts: d.roasts,
        beans: d.beans,
        devices: d.devices,
        blends: d.blends,
        brews: d.brews,
        coachNotes: d.coachNotes,
        settings: d.settings,
        active: d.active,
        obLock: d.settings.lock || "faceid",
        // The journal's front page, unless there's a roast on or nothing to read.
        screen: !d.settings.onboarded ? "onboard" : d.active || !d.roasts.length ? "home" : "learn",
      }));
    });
  }, []);

  /**
   * Auto-lock after time away — but never while a roast is in progress.
   * Getting locked out mid-roast with beans in the machine would be worse
   * than the privacy it buys.
   */
  useEffect(() => {
    let leftAt = 0;
    const onVisibility = () => {
      const s = ref.current;
      if (document.visibilityState === "hidden") {
        leftAt = Date.now();
        return;
      }
      const cfg = s.settings.lockCfg;
      if (cfg.mode === "none" || s.locked || roastInProgress(s.active)) return;
      const mins = cfg.autoLockMinutes;
      if (mins > 0 && leftAt && Date.now() - leftAt > mins * 60_000) {
        setSt((prev) => ({ ...prev, locked: true }));
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const set = useCallback((patch: Partial<AppState>) => {
    const y = window.scrollY;
    setSt((s) => ({
      ...s,
      ...(patch.screen && patch.screen !== s.screen && !patch.trail ? pushed(s, patch.screen, y) : {}),
      ...patch,
    }));
  }, []);

  const back = useCallback((patch?: Partial<AppState>) => {
    setSt((s) => ({ ...s, ...popped(s), ...patch }));
  }, []);

  /**
   * The browser's own Back, and the swipe in from the edge. History only ever
   * holds how deep you are; the trail knows what's there. Leaving three screens
   * for a place at once means walking history back three, which lands later, so
   * `walking` waits for it before touching history again.
   */
  const depth = st.trail.length;
  const walking = useRef(false);
  const syncHistory = useCallback(() => {
    if (walking.current) return;
    const want = ref.current.trail.length;
    let have: number = history.state?.jots ?? 0;
    if (have > want) {
      walking.current = true;
      history.go(want - have);
      return;
    }
    while (have < want) history.pushState({ jots: ++have }, "");
  }, []);
  useEffect(() => {
    history.replaceState({ jots: 0 }, "");
    const onPop = (e: PopStateEvent) => {
      if (walking.current) walking.current = false;
      else {
        const gone = ref.current.trail.length - (e.state?.jots ?? 0);
        if (gone > 0) {
          setSt((s) => ({ ...s, ...popped(s, gone) }));
          return;
        }
      }
      syncHistory();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [syncHistory]);
  useEffect(syncHistory, [depth, syncHistory]);

  const touch = useCallback(() => setSavedAt(Date.now()), []);

  const flash = useCallback((msg: string) => {
    setSt((s) => ({ ...s, toast: msg }));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setSt((s) => ({ ...s, toast: "" })), 1800);
  }, []);

  const dev = useCallback((id?: string): Device => {
    const s = ref.current;
    return s.devices.find((d) => d.id === (id || s.settings.activeDeviceId)) || s.devices[0];
  }, []);

  const devSnap = useCallback((d: Device): DevSnap => {
    const m = METRICS[d.metric] || METRICS.watts;
    return {
      id: d.id,
      name: d.name,
      label: m.label,
      unit: m.unit,
      axis: m.axis,
      steps: m.steps,
      heatMax: d.heatMax || 0,
      fanOpts: FANS[d.fan] || null,
      coolDefault: d.coolDefault,
      coolWatts: d.coolWatts ?? null,
    };
  }, []);

  /**
   * One counter for the whole journal, not one per bean. A roaster's batch
   * log runs in the order things actually went in the machine — batch 9 was
   * the ninth thing you roasted, whatever it was — and this journal's own
   * data already behaves that way: every batch number appears exactly once
   * across every bean, in the order roasted, because that's the order
   * they were logged in. The old per-bean count just never matched it.
   *
   * Always derived from what's actually in `roasts` right now, so a deleted
   * roast's number is never counted — there's no separate ledger to fall out
   * of sync with reality.
   */
  const nextBatch = useCallback((): number => {
    const b = ref.current.roasts.map((r) => r.batch || 0);
    return (b.length ? Math.max(...b) : 0) + 1;
  }, []);

  const persistActive = useCallback(
    (a: ActiveRoast | null) => {
      void saveActive(a).then(touch);
    },
    [touch],
  );

  const patchA = useCallback(
    (p: Partial<ActiveRoast>) => {
      const a = ref.current.active;
      if (!a) return;
      const next = { ...a, ...p };
      // Putting right the reading that came with a turn of the dial corrects
      // the mark that turn made, rather than leaving a guess on the curve.
      const m = turnMark.current;
      if (m && p.watts != null && p.dial == null && Date.now() < m.until)
        next.heatMarks = (a.heatMarks || []).map((x) => (x.t === m.t ? { ...x, watts: p.watts! } : x));
      set({ active: next });
      persistActive(next);
    },
    [set, persistActive],
  );

  /** Milestone tap — the roast state machine. */
  const tap = useCallback(
    (key: MilestoneKey) => {
      const s = ref.current;
      const a = s.active;
      if (!a) return;
      const next: ActiveRoast = { ...a, events: { ...a.events } };
      if (key === "preheat") {
        if (a.events.preheat || a.startedAt) return;
        next.preheatAt = Date.now();
        next.status = "preheating";
        // t is provisional — it becomes negative (relative to charge) below.
        next.events.preheat = { t: 0, dial: a.dial, fan: a.fan, watts: a.watts };
      } else if (key === "charge") {
        if (a.events.charge) return;
        const now = Date.now();
        next.startedAt = now;
        next.status = "roasting";
        next.events.charge = { t: 0, dial: a.dial, fan: a.fan, watts: a.watts };
        if (a.preheatAt) {
          // Re-anchor preheat to charge: negative seconds before beans-in.
          const preheatSec = (now - a.preheatAt) / 1000;
          next.events.preheat = { ...next.events.preheat!, t: -preheatSec };
          next.preheatSec = preheatSec;
        }
      } else {
        if (!a.startedAt || a.events[key]) return;
        const t = (Date.now() - a.startedAt) / 1000;
        next.events[key] = { t, dial: a.dial, fan: a.fan, watts: a.watts };
        if (key === "cooling") {
          // Heat off, fan up, and the metric falls to the device's cooling
          // value — the machine isn't putting energy in any more.
          const D = a.device;
          if (D.heatMax > 0) next.dial = 1;
          if (D.fanOpts) next.fan = D.fanOpts[D.fanOpts.length - 1];
          if (D.coolWatts != null) next.watts = D.coolWatts;
          next.status = "cooling";
          next.coolStartedAt = Date.now();
        }
        if (key === "drop") {
          // Drop ends the roast outright: the clock stops here.
          next.status = "done";
          next.droppedAt = Date.now();
        }
      }
      // Reached only once the tap has actually changed something — the guards
      // above return early on a replay, and a buzz for nothing is a lie.
      haptic(MILESTONE_HAPTIC[key] || "mark");
      beforeTap.current = a;
      turnMark.current = null;
      set({ active: next });
      persistActive(next);
    },
    [set, persistActive],
  );

  const undoTap = useCallback(() => {
    const a = ref.current.active;
    const was = beforeTap.current;
    if (!a || !was || was.id !== a.id) return;
    beforeTap.current = null;
    // Whatever you noted since stays noted.
    const next: ActiveRoast = { ...was, observations: a.observations, heatMarks: a.heatMarks };
    set({ active: next });
    persistActive(next);
  }, [set, persistActive]);

  const turnHeat = useCallback(
    (dial: number, watts: number | null) => {
      const a = ref.current.active;
      if (!a) return;
      const next: ActiveRoast = { ...a, dial, watts: watts ?? a.watts };
      const from = a.startedAt || a.preheatAt;
      if (from && a.status !== "done") {
        const now = Date.now();
        const t = a.startedAt ? (now - a.startedAt) / 1000 : -((now - a.preheatAt!) / 1000);
        const last = turnMark.current;
        // Two turns in quick succession are one change of mind.
        const kept = (a.heatMarks || []).filter((x) => !(last && x.t === last.t && Math.abs(t - last.t) < 4));
        next.heatMarks = [...kept, { t, dial, fan: a.fan, watts: next.watts }];
        turnMark.current = { t, until: now + 20_000 };
      }
      set({ active: next });
      persistActive(next);
    },
    [set, persistActive],
  );

  /**
   * Log what you see, hear or smell at the current moment. Independent of
   * milestones — you watch the beans continuously, so this can be tapped any
   * time. Consecutive readings within a few seconds are merged so a quick
   * colour-then-sound-then-smell tap reads as one observation rather than
   * three logged a beat apart.
   */
  const addObservation = useCallback(
    (patch: { shade?: number; sound?: string; smell?: string }) => {
      const a = ref.current.active;
      if (!a) return;
      const t = a.startedAt
        ? (Date.now() - a.startedAt) / 1000
        : a.preheatAt
          ? -((Date.now() - a.preheatAt) / 1000)
          : 0;
      const obs = [...(a.observations || [])];
      const last = obs[obs.length - 1];
      if (last && Math.abs(t - last.t) < 5) obs[obs.length - 1] = { ...last, ...patch, t: last.t };
      else obs.push({ t, ...patch });
      const next: ActiveRoast = { ...a, observations: obs };
      haptic("tick");
      set({ active: next });
      persistActive(next);
    },
    [set, persistActive],
  );

  /**
   * Log where the heat stands right now. Unlimited and free-standing: you move
   * the dial whenever the roast asks for it, not only at checkpoints, and each
   * mark becomes another point on the curve.
   */
  const addHeatMark = useCallback(() => {
    const a = ref.current.active;
    if (!a) return;
    const t = a.startedAt
      ? (Date.now() - a.startedAt) / 1000
      : a.preheatAt
        ? -((Date.now() - a.preheatAt) / 1000)
        : 0;
    const next: ActiveRoast = {
      ...a,
      heatMarks: [...(a.heatMarks || []), { t, dial: a.dial, fan: a.fan, watts: a.watts }],
    };
    haptic("mark");
    turnMark.current = null;
    set({ active: next });
    persistActive(next);
  }, [set, persistActive]);

  const undoHeatMark = useCallback(() => {
    const a = ref.current.active;
    if (!a || !a.heatMarks?.length) return;
    const next: ActiveRoast = { ...a, heatMarks: a.heatMarks.slice(0, -1) };
    turnMark.current = null;
    set({ active: next });
    persistActive(next);
  }, [set, persistActive]);

  const undoObservation = useCallback(() => {
    const a = ref.current.active;
    if (!a || !a.observations?.length) return;
    const next: ActiveRoast = { ...a, observations: a.observations.slice(0, -1) };
    set({ active: next });
    persistActive(next);
  }, [set, persistActive]);

  const startRoast = useCallback(
    (from?: { roast?: Roast; beanId?: string }) => {
      const s = ref.current;
      const r = from?.roast;
      const want = r?.beanId || from?.beanId;
      const bean = s.beans.find((b) => b.id === want) || s.beans.find((b) => r && b.name === r.beanName);
      set({
        screen: "setup",
        setupMode: s.beans.length ? "pick" : "new",
        setupBeanId: bean?.id ?? null,
        followId: (bean && r?.events?.drop && r.id) || null,
        setupName: "",
        setupOrigin: "",
        setupProcess: "",
        setupDesc: "",
        setupFlavors: {},
        setupGreen: bean && r?.greenWeight ? String(r.greenWeight) : "",
        setupBatch: null,
        setupLabel: "",
      });
    },
    [set],
  );

  const beginRoast = useCallback((setup?: Partial<AppState>) => {
    const s = { ...ref.current, ...setup };
    const g = parseFloat(s.setupGreen);
    let bean: Bean | undefined;
    let beans = s.beans;
    if (s.setupMode === "pick") bean = s.beans.find((b) => b.id === s.setupBeanId);
    else if (s.setupName.trim()) {
      bean = {
        id: "b" + Date.now(),
        name: s.setupName.trim(),
        origin: s.setupOrigin.trim(),
        process: s.setupProcess,
        desc: s.setupDesc.trim(),
        ...(Object.keys(s.setupFlavors).length ? { flavors: { ...s.setupFlavors } } : {}),
      };
      beans = [bean, ...s.beans];
      void saveBean(bean).then(touch);
    }
    if (!bean || !g || g <= 0) return;
    const device = dev();
    const D = devSnap(device);
    const prior = s.roasts.filter((r) => r.beanName === bean!.name && r.events && r.events.drop);
    prior.sort((x, y) => (y.rating || 0) - (x.rating || 0) || y.createdAt - x.createdAt);
    // An explicit pick wins; otherwise follow the best-rated prior batch.
    const g0 = s.followId ? s.roasts.find((r) => r.id === s.followId) : prior[0];
    const ghost = g0
      ? {
          batch: g0.batch || 1,
          rating: g0.rating || 0,
          events: g0.events,
          heatMarks: g0.heatMarks,
          durationSec: g0.durationSec,
        }
      : null;
    const active: ActiveRoast = {
      id: "r" + Date.now(),
      createdAt: Date.now(),
      beanId: bean.id,
      beanName: bean.name,
      origin: bean.origin,
      process: bean.process,
      beanDesc: bean.desc || "",
      greenWeight: g,
      batch: s.setupBatch != null ? s.setupBatch : nextBatch(),
      label: s.setupLabel.trim() || undefined,
      ghost,
      followedRoastId: g0?.id,
      device: D,
      deviceName: D.name,
      unit: D.unit,
      axis: D.axis,
      status: "idle",
      startedAt: null,
      preheatAt: null,
      dial: D.heatMax ? Math.ceil(D.heatMax * 0.6) : 0,
      // Start on the highest fan setting. Low was the old default and it's the
      // wrong one for a popper — you want full airflow from the charge.
      fan: D.fanOpts ? D.fanOpts[D.fanOpts.length - 1] : null,
      watts: (METRICS[device.metric] || METRICS.watts).start,
      events: {},
      coolStartedAt: null,
      coolDuration: D.coolDefault,
      observations: [],
      heatMarks: [],
      droppedAt: null,
    };
    // The form is spent; behind a roast there's only the Roast place.
    set({
      beans,
      screen: "live",
      active,
      trail: [{ ...HOME }],
      openAt: 0,
      hopperBean: null,
      hopperGreen: null,
      hopperFollow: null,
    });
    persistActive(active);
  }, [dev, devSnap, nextBatch, set, persistActive, touch]);

  const savePost = useCallback(() => {
    const s = ref.current;
    const a = s.active;
    if (!a) return;
    const ev = a.events;
    const total = ev.drop ? ev.drop.t : ev.fcEnds ? ev.fcEnds.t : ev.fc ? ev.fc.t : 0;
    const rw = parseFloat(s.postWeight);
    const rec: Roast = {
      id: a.id,
      createdAt: a.createdAt,
      beanId: a.beanId,
      beanName: a.beanName,
      origin: a.origin,
      process: a.process,
      beanDesc: a.beanDesc,
      batch: a.batch,
      label: a.label,
      greenWeight: a.greenWeight,
      deviceName: a.deviceName,
      unit: a.unit,
      axis: a.axis,
      events: a.events,
      roastedWeight: isNaN(rw) ? null : rw,
      roastLevel: s.postLevel,
      evenness: s.postEven,
      rating: s.postRating,
      notes: s.postNotes,
      tags: s.postTags,
      durationSec: total,
      preheatSec: a.preheatSec,
      observations: a.observations,
      heatMarks: a.heatMarks,
      finishedAt: Date.now(),
      followedRoastId: a.followedRoastId,
    };
    // A country the journal has never seen — the passport gains a stamp, and
    // that is rare enough to be worth feeling. Saving on its own stays silent.
    const origin = (a.origin || "").trim().toLowerCase();
    if (origin && !s.roasts.some((r) => (r.origin || "").trim().toLowerCase() === origin)) {
      haptic("stamp");
    }
    set({
      roasts: [rec, ...s.roasts],
      active: null,
      detailId: rec.id,
      compareId: null,
      screen: "detail",
      trail: [{ ...HOME, screen: "bags" }],
      openAt: 0,
    });
    void saveRoast(rec).then(touch);
    persistActive(null);
  }, [set, persistActive, touch]);

  const discardActive = useCallback(() => {
    set({ active: null, screen: "home", trail: [], openAt: 0 });
    persistActive(null);
  }, [set, persistActive]);

  const persistSettings = useCallback(
    (settings: Settings) => {
      void saveSettings(settings).then(touch);
    },
    [touch],
  );

  const setFeel = useCallback(
    (feel: Feel) => {
      const settings = { ...ref.current.settings, feel };
      set({ settings });
      persistSettings(settings);
    },
    [set, persistSettings],
  );

  const setHaptics = useCallback(
    (on: boolean) => {
      const settings = { ...ref.current.settings, haptics: on };
      setHapticsEnabled(on);
      // Turning them on answers its own question: you feel what you just chose.
      if (on) haptic("mark");
      set({ settings });
      persistSettings(settings);
    },
    [set, persistSettings],
  );

  const saveDraft = useCallback(() => {
    const s = ref.current;
    const dr = s.draft;
    if (!dr || !dr.name.trim()) return;
    const d: Device = { ...dr, name: dr.name.trim(), id: dr.id || "d" + Date.now() };
    const existed = s.devices.some((x) => x.id === d.id);
    const devices = existed ? s.devices.map((x) => (x.id === d.id ? d : x)) : [...s.devices, d];
    const settings = { ...s.settings, activeDeviceId: d.id };
    back({ devices, settings, draft: null });
    void saveDevice(d).then(touch);
    persistSettings(settings);
  }, [back, persistSettings, touch]);

  const deleteDraft = useCallback(() => {
    const s = ref.current;
    const dr = s.draft;
    if (!dr || !dr.id || s.devices.length <= 1) return;
    const devices = s.devices.filter((x) => x.id !== dr.id);
    const settings = {
      ...s.settings,
      activeDeviceId: s.settings.activeDeviceId === dr.id ? devices[0].id : s.settings.activeDeviceId,
    };
    back({ devices, settings, draft: null });
    void dbDeleteDevice(dr.id).then(touch);
    persistSettings(settings);
  }, [back, persistSettings, touch]);

  /** Save the bean being edited. Renames propagate to that bean's roasts. */
  const saveBeanDraft = useCallback(() => {
    const s = ref.current;
    const dr = s.beanDraft;
    if (!dr || !dr.name.trim()) return;
    const b: Bean = { ...dr, name: dr.name.trim(), id: dr.id || "b" + Date.now() };
    const existed = s.beans.some((x) => x.id === b.id);
    const beans = existed ? s.beans.map((x) => (x.id === b.id ? b : x)) : [b, ...s.beans];

    // Keep already-logged roasts consistent with the edited profile.
    const prev = s.beans.find((x) => x.id === b.id);
    const touched: Roast[] = [];
    const roasts = s.roasts.map((r) => {
      const isMine = r.beanId === b.id || (!r.beanId && prev && r.beanName === prev.name);
      if (!isMine) return r;
      const upd = { ...r, beanId: b.id, beanName: b.name, origin: b.origin, process: b.process, beanDesc: b.desc };
      touched.push(upd);
      return upd;
    });

    // A roast half-edited underneath this one would otherwise save the old name back.
    const rd = s.roastDraft;
    const roastDraft =
      rd && touched.some((r) => r.id === rd.id)
        ? { ...rd, beanId: b.id, beanName: b.name, origin: b.origin, process: b.process, beanDesc: b.desc }
        : rd;
    back({ beans, roasts, roastDraft, beanDraft: null });
    void saveBean(b).then(touch);
    if (touched.length) void saveRoasts(touched);
    flash(existed ? "Bean updated" : "Bean saved");
  }, [back, touch, flash]);

  const deleteBeanDraft = useCallback(() => {
    const s = ref.current;
    const dr = s.beanDraft;
    if (!dr || !dr.id) return;
    const beans = s.beans.filter((x) => x.id !== dr.id);
    // Roasts are the journal — deleting a bean profile must never delete them.
    back({
      beans,
      beanDraft: null,
      setupBeanId: s.setupBeanId === dr.id ? null : s.setupBeanId,
    });
    void dbDeleteBean(dr.id).then(touch);
    flash("Bean profile deleted — its roasts are kept");
  }, [back, touch, flash]);

  /** Save edits to a roast already in the journal. */
  const saveRoastDraft = useCallback(() => {
    const s = ref.current;
    const dr = s.roastDraft;
    if (!dr) return;
    const roasts = s.roasts.map((r) => (r.id === dr.id ? dr : r));
    back({ roasts, roastDraft: null });
    void saveRoast(dr).then(touch);
    flash("Roast updated");
  }, [set, touch, flash]);

  const deleteRoastDraft = useCallback(() => {
    const s = ref.current;
    const dr = s.roastDraft;
    if (!dr) return;
    const roasts = s.roasts.filter((r) => r.id !== dr.id);
    const published = { ...s.settings.published };
    delete published[dr.id];
    const settings = { ...s.settings, published };
    // Clear anything still pointing at the deleted roast.
    set({
      roasts,
      settings,
      roastDraft: null,
      detailId: null,
      compareId: s.compareId === dr.id ? null : s.compareId,
      shareId: s.shareId === dr.id ? null : s.shareId,
      screen: "bags",
      trail: [],
      openAt: 0,
    });
    void dbDeleteRoast(dr.id).then(touch);
    persistSettings(settings);
    flash("Roast deleted");
  }, [set, touch, flash, persistSettings]);

  const saveBrew = useCallback(
    (b: Brew, toast: string) => {
      const s = ref.current;
      const brews = s.brews.some((x) => x.id === b.id) ? s.brews.map((x) => (x.id === b.id ? b : x)) : [b, ...s.brews];
      set({ brews });
      void dbSaveBrew(b).then(touch);
      flash(toast);
    },
    [set, touch, flash],
  );

  const setGone = useCallback(
    (roastId: string, gone: Roast["gone"] | null) => {
      const s = ref.current;
      const r = s.roasts.find((x) => x.id === roastId);
      if (!r) return;
      const next: Roast = { ...r, gone: gone || undefined };
      set({ roasts: s.roasts.map((x) => (x.id === roastId ? next : x)) });
      void saveRoast(next).then(touch);
      const b = "B" + (r.batch || 1);
      flash(!gone ? b + " is back on the counter" : gone.how === "gifted" ? b + " given away" : b + " finished");
    },
    [set, touch, flash],
  );

  const setWaterUnit = useCallback(
    (waterUnit: WaterUnit) => {
      const settings = { ...ref.current.settings, waterUnit };
      set({ settings });
      persistSettings(settings);
    },
    [set, persistSettings],
  );

  const deleteBrew = useCallback(
    (id: string) => {
      set({ brews: ref.current.brews.filter((x) => x.id !== id) });
      void dbDeleteBrew(id).then(touch);
      flash("Brew deleted");
    },
    [set, touch, flash],
  );

  /** Set a bean's tasting profile directly (used from the roast editor). */
  const setBeanFlavors = useCallback(
    (beanId: string, flavors: Record<string, number>) => {
      const s = ref.current;
      const bean = s.beans.find((b) => b.id === beanId);
      if (!bean) return;
      const updated = { ...bean, flavors };
      set({ beans: s.beans.map((b) => (b.id === beanId ? updated : b)) });
      void saveBean(updated).then(touch);
    },
    [set, touch],
  );

  const useDevice = useCallback(
    (id: string) => {
      const settings = { ...ref.current.settings, activeDeviceId: id };
      set({ settings });
      persistSettings(settings);
    },
    [set, persistSettings],
  );

  const toggleWishlist = useCallback(
    (origin: string) => {
      const s = ref.current;
      const wanted = s.settings.wishlist.includes(origin);
      const settings = {
        ...s.settings,
        wishlist: wanted ? s.settings.wishlist.filter((x) => x !== origin) : [...s.settings.wishlist, origin],
      };
      set({ settings });
      persistSettings(settings);
    },
    [set, persistSettings],
  );

  const togglePublish = useCallback(
    (roastId: string) => {
      const s = ref.current;
      const published = { ...s.settings.published };
      let msg: string;
      if (published[roastId]) {
        delete published[roastId];
        msg = "Link revoked";
      } else {
        published[roastId] = Math.random().toString(36).slice(2, 7);
        msg = "Link created";
      }
      const settings = { ...s.settings, published };
      set({ settings });
      persistSettings(settings);
      flash(msg);
    },
    [set, persistSettings, flash],
  );

  const finishOnboarding = useCallback(
    (toast?: string) => {
      const s = ref.current;
      const settings = { ...s.settings, onboarded: true, lock: s.obLock };
      set({ settings, screen: "home" });
      persistSettings(settings);
      if (toast) flash(toast);
    },
    [set, persistSettings, flash],
  );

  const exportJournal = useCallback(() => {
    const s = ref.current;
    const shape = buildExport({ ...s, wishlist: s.settings.wishlist });
    const blob = new Blob([JSON.stringify(shape, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "coffee-jots-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    const settings = { ...s.settings, lastExportAt: Date.now() };
    set({ settings });
    persistSettings(settings);
    flash("Journal exported");
  }, [set, persistSettings, flash]);

  /** Apply a parsed journal, replacing what's on the device. */
  const applyImport = useCallback(
    (d: ImportedJournal) => {
      const s = ref.current;
      const beans = d.beans || s.beans;
      const devices = d.devices || s.devices;
      const roasts = [...d.roasts].sort((a, b) => b.createdAt - a.createdAt);
      const brews = [...d.brews].sort((a, b) => b.createdAt - a.createdAt);
      const { blends, coachNotes } = d;
      const settings = {
        ...s.settings,
        wishlist: d.wishlist,
        activeDeviceId: devices.find((x) => x.id === s.settings.activeDeviceId)
          ? s.settings.activeDeviceId
          : devices[0].id,
      };
      set({ roasts, beans, devices, blends, brews, coachNotes, settings, pendingImport: null, screen: "home", trail: [], openAt: 0 });
      replaceJournal({ roasts, beans, devices, blends, brews, coachNotes })
        .then(touch)
        .catch(() => flash("Restore didn't save. Reload and try again"));
      persistSettings(settings);
      flash("Imported " + roasts.length + " roasts");
    },
    [set, persistSettings, flash, touch],
  );

  /**
   * Read a backup file. If it would overwrite an existing journal we stash it
   * and let the UI confirm — a native confirm() is silently suppressed in
   * installed PWAs, which would drop the import without explanation.
   */
  const importJournal = useCallback(
    (file: File) => {
      const fr = new FileReader();
      fr.onload = () => {
        const d = readExport(String(fr.result));
        if (d === "invalid") flash("That file isn't a Jots journal");
        else if (d === "newer") flash("That backup needs a newer Jots");
        else if (ref.current.roasts.length > 0) set({ pendingImport: d });
        else applyImport(d);
      };
      fr.readAsText(file);
    },
    [set, flash, applyImport],
  );

  const confirmImport = useCallback(() => {
    const d = ref.current.pendingImport;
    if (d) applyImport(d);
  }, [applyImport]);

  const cancelImport = useCallback(() => set({ pendingImport: null }), [set]);

  // ---- profile ----

  const saveProfile = useCallback(
    (p: Partial<Profile>) => {
      const s = ref.current;
      const profile = { ...s.settings.profile, ...p };
      if (profile.since == null) profile.since = Date.now();
      const settings = { ...s.settings, profile };
      set({ settings });
      persistSettings(settings);
    },
    [set, persistSettings],
  );

  // ---- lock ----

  const unlock = useCallback(() => set({ locked: false }), [set]);

  const lockNow = useCallback(() => {
    if (ref.current.settings.lockCfg.mode === "none") return;
    set({ locked: true });
  }, [set]);

  /**
   * The backup code must be generated exactly once — the user writes it down,
   * so a second generation would invalidate the copy in their logbook. The ref
   * guard covers the window before a setState has committed (and StrictMode's
   * double-invocation), which the settings check alone can't.
   */
  const ensureBackupCode = useCallback((): string => {
    const s = ref.current;
    const existing = s.settings.lockCfg.backupCode || backupGuard.current;
    if (existing) {
      backupGuard.current = existing;
      return existing;
    }
    const code = generateBackupCode();
    backupGuard.current = code;
    const settings = { ...s.settings, lockCfg: { ...s.settings.lockCfg, backupCode: code } };
    set({ settings });
    persistSettings(settings);
    return code;
  }, [set, persistSettings]);

  const enablePasskeyLock = useCallback(async (): Promise<boolean> => {
    const s = ref.current;
    const label = s.settings.profile.displayName || s.settings.profile.roastery || "Coffee Jots";
    const credentialId = await createPasskey(label);
    if (!credentialId) return false;
    const settings: Settings = {
      ...s.settings,
      lock: "faceid",
      lockCfg: {
        ...s.settings.lockCfg,
        mode: "passkey",
        credentialId,
        backupCode: s.settings.lockCfg.backupCode || backupGuard.current || generateBackupCode(),
      },
    };
    set({ settings });
    persistSettings(settings);
    return true;
  }, [set, persistSettings]);

  const enablePasscodeLock = useCallback(
    async (code: string): Promise<boolean> => {
      if (!/^\d{4,8}$/.test(code)) return false;
      const s = ref.current;
      const salt = randomSalt();
      const hash = await hashPasscode(code, salt);
      const settings: Settings = {
        ...s.settings,
        lock: "passcode",
        lockCfg: {
          ...s.settings.lockCfg,
          mode: "passcode",
          passcodeHash: hash,
          passcodeSalt: salt,
          credentialId: null,
          backupCode: s.settings.lockCfg.backupCode || backupGuard.current || generateBackupCode(),
        },
      };
      set({ settings });
      persistSettings(settings);
      return true;
    },
    [set, persistSettings],
  );

  const checkPasscode = useCallback(async (code: string): Promise<boolean> => {
    const cfg = ref.current.settings.lockCfg;
    if (!cfg.passcodeHash || !cfg.passcodeSalt) return false;
    const hash = await hashPasscode(code, cfg.passcodeSalt);
    return safeEqual(hash, cfg.passcodeHash);
  }, []);

  const disableLock = useCallback(() => {
    const s = ref.current;
    const settings: Settings = {
      ...s.settings,
      lock: "none",
      lockCfg: { ...s.settings.lockCfg, mode: "none", credentialId: null, passcodeHash: null, passcodeSalt: null },
    };
    set({ settings, locked: false });
    persistSettings(settings);
  }, [set, persistSettings]);

  const setAutoLockMinutes = useCallback(
    (m: number) => {
      const s = ref.current;
      const settings = { ...s.settings, lockCfg: { ...s.settings.lockCfg, autoLockMinutes: m } };
      set({ settings });
      persistSettings(settings);
    },
    [set, persistSettings],
  );

  const value = useMemo<Store>(
    () => ({
      st,
      set,
      back,
      startRoast,
      flash,
      dev,
      devSnap,
      nextBatch,
      tap,
      patchA,
      addObservation,
      undoObservation,
      addHeatMark,
      undoHeatMark,
      turnHeat,
      undoTap,
      beginRoast,
      savePost,
      discardActive,
      setHaptics,
      setFeel,
      saveDraft,
      deleteDraft,
      saveBeanDraft,
      deleteBeanDraft,
      saveRoastDraft,
      deleteRoastDraft,
      saveBrew,
      setGone,
      setWaterUnit,
      deleteBrew,
      setBeanFlavors,
      useDevice,
      toggleWishlist,
      togglePublish,
      finishOnboarding,
      exportJournal,
      importJournal,
      confirmImport,
      cancelImport,
      savedAt,
      saveProfile,
      unlock,
      lockNow,
      enablePasskeyLock,
      enablePasscodeLock,
      disableLock,
      checkPasscode,
      setAutoLockMinutes,
      ensureBackupCode,
    }),
    [
      st,
      set,
      back,
      startRoast,
      flash,
      dev,
      devSnap,
      nextBatch,
      tap,
      patchA,
      addObservation,
      undoObservation,
      addHeatMark,
      undoHeatMark,
      turnHeat,
      undoTap,
      beginRoast,
      savePost,
      discardActive,
      setHaptics,
      setFeel,
      saveDraft,
      deleteDraft,
      saveBeanDraft,
      deleteBeanDraft,
      saveRoastDraft,
      deleteRoastDraft,
      saveBrew,
      setGone,
      setWaterUnit,
      deleteBrew,
      setBeanFlavors,
      useDevice,
      toggleWishlist,
      togglePublish,
      finishOnboarding,
      exportJournal,
      importJournal,
      confirmImport,
      cancelImport,
      savedAt,
      saveProfile,
      unlock,
      lockNow,
      enablePasskeyLock,
      enablePasscodeLock,
      disableLock,
      checkPasscode,
      setAutoLockMinutes,
      ensureBackupCode,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
