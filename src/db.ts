import Dexie, { type Table } from "dexie";
import type { ActiveRoast, Bean, BlendRecipe, Brew, CoachNote, Device, Roast, Settings } from "./types";

/** All Dexie access lives in this file. */

interface KV {
  key: string;
  value: unknown;
}

/**
 * A brew as stored. IndexedDB can't index a field inside an array of objects,
 * so the roast ids are copied out to a flat list; it never leaves this file.
 */
type BrewRow = Brew & { roastIds: string[] };

const toBrewRow = (b: Brew): BrewRow => ({ ...b, roastIds: [...new Set((b.inputs || []).map((i) => i.roastId))] });
const fromBrewRow = ({ roastIds: _, ...b }: BrewRow): Brew => b;

class JotsDB extends Dexie {
  roasts!: Table<Roast, string>;
  beans!: Table<Bean, string>;
  devices!: Table<Device, string>;
  settings!: Table<KV, string>;
  blends!: Table<BlendRecipe, string>;
  brews!: Table<BrewRow, string>;
  coachNotes!: Table<CoachNote, string>;

  constructor() {
    super("coffeejots");
    this.version(1).stores({
      roasts: "id, createdAt, beanName, origin",
      beans: "id, name",
      devices: "id",
      settings: "key",
    });
    // Only adds tables: every new roast field is optional, so nothing to upgrade.
    this.version(2).stores({
      blends: "id, createdAt",
      brews: "id, createdAt, *roastIds",
      coachNotes: "id, createdAt, roastId, beanId, blendId",
    });
  }
}

export const db = new JotsDB();

export const DEFAULT_DEVICE: Device = {
  id: "d1",
  name: "Popper",
  metric: "watts",
  heatMax: 7,
  fan: "ohl",
  coolDefault: 180,
  coolWatts: 60,
  note: "air roaster · watt meter clipped on",
};

export const DEFAULT_PROFILE = {
  displayName: "",
  roastery: "",
  avatar: null,
  since: null,
  bagColor: "#C9A574",
  bagColor2: "#3A2116",
  bagPattern: "solid",
};

export const DEFAULT_LOCK = {
  mode: "none" as const,
  credentialId: null,
  passcodeHash: null,
  passcodeSalt: null,
  backupCode: null,
  autoLockMinutes: 15,
};

export const DEFAULT_SETTINGS: Settings = {
  activeDeviceId: DEFAULT_DEVICE.id,
  wishlist: [],
  onboarded: false,
  published: {},
  lock: "faceid",
  lastExportAt: null,
  profile: DEFAULT_PROFILE,
  lockCfg: DEFAULT_LOCK,
  haptics: true,
};

const LEGACY_KEY = "coffeejots.db.v1";

/** One-time import of the prototype's localStorage blob, if present. */
async function migrateFromLocalStorage(): Promise<void> {
  const done = await db.settings.get("migratedLegacy");
  if (done) return;
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (raw) {
      const legacy = JSON.parse(raw);
      if (legacy && Array.isArray(legacy.roasts)) {
        const existing = await db.roasts.count();
        if (existing === 0) {
          await db.transaction("rw", db.roasts, db.beans, db.devices, db.settings, async () => {
            await db.roasts.bulkPut(legacy.roasts);
            if (Array.isArray(legacy.beans)) await db.beans.bulkPut(legacy.beans);
            if (Array.isArray(legacy.devices) && legacy.devices.length) await db.devices.bulkPut(legacy.devices);
            const s: Settings = {
              ...DEFAULT_SETTINGS,
              activeDeviceId: legacy.activeDeviceId || DEFAULT_SETTINGS.activeDeviceId,
              wishlist: legacy.wishlist || [],
              onboarded: !!legacy.onboarded,
              published: legacy.published || {},
            };
            await db.settings.put({ key: "settings", value: s });
            if (legacy.active) await db.settings.put({ key: "active", value: legacy.active });
          });
        }
      }
    }
  } catch {
    // a corrupt legacy blob should never block the app
  }
  await db.settings.put({ key: "migratedLegacy", value: true });
}

export interface LoadedDB {
  roasts: Roast[];
  beans: Bean[];
  devices: Device[];
  settings: Settings;
  active: ActiveRoast | null;
  blends: BlendRecipe[];
  brews: Brew[];
  coachNotes: CoachNote[];
}

export async function loadAll(): Promise<LoadedDB> {
  await migrateFromLocalStorage();
  let devices = await db.devices.toArray();
  if (devices.length === 0) {
    await db.devices.put(DEFAULT_DEVICE);
    devices = [DEFAULT_DEVICE];
  } else {
    // Backfill cooling watts on devices created before the setting existed,
    // otherwise tapping Cooling would do nothing on an established journal.
    // Only for watt meters — a "60°" cooling temperature isn't meaningful.
    const needsCoolWatts = devices.filter((d) => d.coolWatts == null && d.metric === "watts");
    if (needsCoolWatts.length) {
      const patched = needsCoolWatts.map((d) => ({ ...d, coolWatts: 60 }));
      await db.devices.bulkPut(patched);
      devices = devices.map((d) => patched.find((p) => p.id === d.id) || d);
    }
  }
  const roasts = await db.roasts.orderBy("createdAt").reverse().toArray();
  const beans = await db.beans.toArray();
  const settingsRow = await db.settings.get("settings");
  const stored = (settingsRow?.value as Partial<Settings>) || {};
  // profile/lockCfg are nested, so merge them explicitly — journals saved before
  // these existed must still pick up the defaults rather than get `undefined`.
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...stored,
    profile: { ...DEFAULT_PROFILE, ...(stored.profile || {}) },
    lockCfg: { ...DEFAULT_LOCK, ...(stored.lockCfg || {}) },
  };
  if (!devices.find((d) => d.id === settings.activeDeviceId)) settings.activeDeviceId = devices[0].id;
  const activeRow = await db.settings.get("active");
  const active = (activeRow?.value as ActiveRoast | null) || null;
  const blends = await db.blends.toArray();
  const brews = (await db.brews.orderBy("createdAt").reverse().toArray()).map(fromBrewRow);
  const coachNotes = await db.coachNotes.toArray();
  return { roasts, beans, devices, settings, active, blends, brews, coachNotes };
}

export async function saveRoast(r: Roast): Promise<void> {
  await db.roasts.put(r);
}

export async function saveRoasts(rs: Roast[]): Promise<void> {
  await db.roasts.bulkPut(rs);
}

export async function deleteRoast(id: string): Promise<void> {
  await db.roasts.delete(id);
}

export async function saveBean(b: Bean): Promise<void> {
  await db.beans.put(b);
}

export async function deleteBean(id: string): Promise<void> {
  await db.beans.delete(id);
}

export async function saveDevice(d: Device): Promise<void> {
  await db.devices.put(d);
}

export async function deleteDevice(id: string): Promise<void> {
  await db.devices.delete(id);
}

export async function saveBrew(b: Brew): Promise<void> {
  await db.brews.put(toBrewRow(b));
}

export async function deleteBrew(id: string): Promise<void> {
  await db.brews.delete(id);
}

export interface JournalTables {
  roasts: Roast[];
  beans: Bean[];
  devices: Device[];
  blends: BlendRecipe[];
  brews: Brew[];
  coachNotes: CoachNote[];
}

/** Restore a backup: swap every journal table at once, or none if any write fails. */
export async function replaceJournal(j: JournalTables): Promise<void> {
  const tables = [db.roasts, db.beans, db.devices, db.blends, db.brews, db.coachNotes];
  await db.transaction("rw", tables, async () => {
    await Promise.all(tables.map((t) => t.clear()));
    await db.roasts.bulkPut(j.roasts);
    await db.beans.bulkPut(j.beans);
    await db.devices.bulkPut(j.devices);
    await db.blends.bulkPut(j.blends);
    await db.brews.bulkPut(j.brews.map(toBrewRow));
    await db.coachNotes.bulkPut(j.coachNotes);
  });
}

export async function saveSettings(s: Settings): Promise<void> {
  await db.settings.put({ key: "settings", value: s });
}

export async function saveActive(a: ActiveRoast | null): Promise<void> {
  await db.settings.put({ key: "active", value: a });
}

export async function storageEstimate(): Promise<string> {
  try {
    const est = await navigator.storage?.estimate?.();
    if (est?.usage != null) {
      const kb = est.usage / 1024;
      return kb > 1024 ? (kb / 1024).toFixed(1) + " MB" : kb.toFixed(1) + " KB";
    }
  } catch {
    /* not supported */
  }
  return "—";
}
