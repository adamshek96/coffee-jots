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
import { haptic, setHapticsEnabled } from "./lib/haptics";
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
} from "./types";

export type Screen =
  | "onboard"
  | "home"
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

export interface AppState {
  loaded: boolean;
  locked: boolean;
  screen: Screen;
  q: string;
  detailId: string | null;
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
  brewId: string | null;
  /** Where a brew's back button goes: the list, Home, or the roast it was opened from. */
  brewBack: Screen;
  pendingImport: ImportedJournal | null;
  ghostOn: boolean;
  compareId: string | null;
  shareKind: "roast" | "passport" | null;
  shareId: string | null;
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

const initialState: AppState = {
  loaded: false,
  locked: false,
  screen: "home",
  q: "",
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
  brewBack: "brews",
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
  set: (patch: Partial<AppState>) => void;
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
  beginRoast: () => void;
  savePost: () => void;
  discardActive: () => void;
  setHaptics: (on: boolean) => void;
  saveDraft: () => void;
  deleteDraft: () => void;
  saveBeanDraft: () => void;
  deleteBeanDraft: () => void;
  saveRoastDraft: () => void;
  deleteRoastDraft: () => void;
  /** Add a brew or replace the one with its id. */
  saveBrew: (b: Brew, toast: string) => void;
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
        screen: d.settings.onboarded ? "home" : "onboard",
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
    setSt((s) => ({ ...s, ...patch }));
  }, []);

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
    set({ active: next });
    persistActive(next);
  }, [set, persistActive]);

  const undoHeatMark = useCallback(() => {
    const a = ref.current.active;
    if (!a || !a.heatMarks?.length) return;
    const next: ActiveRoast = { ...a, heatMarks: a.heatMarks.slice(0, -1) };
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

  const beginRoast = useCallback(() => {
    const s = ref.current;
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
    set({ beans, screen: "live", active });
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
    set({ roasts: [rec, ...s.roasts], active: null, detailId: rec.id, compareId: null, screen: "detail" });
    void saveRoast(rec).then(touch);
    persistActive(null);
  }, [set, persistActive, touch]);

  const discardActive = useCallback(() => {
    set({ active: null, screen: "home" });
    persistActive(null);
  }, [set, persistActive]);

  const persistSettings = useCallback(
    (settings: Settings) => {
      void saveSettings(settings).then(touch);
    },
    [touch],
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
    set({ devices, settings, draft: null, screen: "devices" });
    void saveDevice(d).then(touch);
    persistSettings(settings);
  }, [set, persistSettings, touch]);

  const deleteDraft = useCallback(() => {
    const s = ref.current;
    const dr = s.draft;
    if (!dr || !dr.id || s.devices.length <= 1) return;
    const devices = s.devices.filter((x) => x.id !== dr.id);
    const settings = {
      ...s.settings,
      activeDeviceId: s.settings.activeDeviceId === dr.id ? devices[0].id : s.settings.activeDeviceId,
    };
    set({ devices, settings, draft: null, screen: "devices" });
    void dbDeleteDevice(dr.id).then(touch);
    persistSettings(settings);
  }, [set, persistSettings, touch]);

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

    set({ beans, roasts, beanDraft: null, screen: "beans" });
    void saveBean(b).then(touch);
    if (touched.length) void saveRoasts(touched);
    flash(existed ? "Bean updated" : "Bean saved");
  }, [set, touch, flash]);

  const deleteBeanDraft = useCallback(() => {
    const s = ref.current;
    const dr = s.beanDraft;
    if (!dr || !dr.id) return;
    const beans = s.beans.filter((x) => x.id !== dr.id);
    // Roasts are the journal — deleting a bean profile must never delete them.
    set({
      beans,
      beanDraft: null,
  roastDraft: null,
      screen: "beans",
      setupBeanId: s.setupBeanId === dr.id ? null : s.setupBeanId,
    });
    void dbDeleteBean(dr.id).then(touch);
    flash("Bean profile deleted — its roasts are kept");
  }, [set, touch, flash]);

  /** Save edits to a roast already in the journal. */
  const saveRoastDraft = useCallback(() => {
    const s = ref.current;
    const dr = s.roastDraft;
    if (!dr) return;
    const roasts = s.roasts.map((r) => (r.id === dr.id ? dr : r));
    set({ roasts, roastDraft: null, detailId: dr.id, screen: "detail" });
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
      screen: "home",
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
      set({ roasts, beans, devices, blends, brews, coachNotes, settings, pendingImport: null, screen: "home" });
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
      beginRoast,
      savePost,
      discardActive,
      setHaptics,
      saveDraft,
      deleteDraft,
      saveBeanDraft,
      deleteBeanDraft,
      saveRoastDraft,
      deleteRoastDraft,
      saveBrew,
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
      beginRoast,
      savePost,
      discardActive,
      setHaptics,
      saveDraft,
      deleteDraft,
      saveBeanDraft,
      deleteBeanDraft,
      saveRoastDraft,
      deleteRoastDraft,
      saveBrew,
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
