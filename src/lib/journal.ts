import type {
  Bean,
  BlendRecipe,
  Brew,
  CoachNote,
  Device,
  ExportShape,
  ImportedJournal,
  Roast,
} from "../types";

/** The backup file format: written as version 2, read as version 1 or 2. */

export interface JournalData {
  roasts: Roast[];
  beans: Bean[];
  devices: Device[];
  wishlist: string[];
  blends: BlendRecipe[];
  brews: Brew[];
  coachNotes: CoachNote[];
}

/** Fields are picked by name, so callers can pass wider state without leaking it. */
export function buildExport(j: JournalData, now = new Date()): ExportShape {
  return {
    v: 2,
    exportedAt: now.toISOString(),
    roasts: j.roasts,
    beans: j.beans,
    devices: j.devices,
    wishlist: j.wishlist,
    blends: j.blends,
    brews: j.brews,
    coachNotes: j.coachNotes,
  };
}

const list = <T>(x: unknown): T[] => (Array.isArray(x) ? x : []);

/**
 * Parse a backup. Records pass through untouched, unknown fields included, so
 * nothing an older or newer build logged is lost on the way in.
 *
 * "newer" is refused rather than half-read: a restore replaces the journal,
 * and dropping parts of it silently would be the worst way to find out.
 */
export function readExport(text: string): ImportedJournal | "invalid" | "newer" {
  let d: Partial<Record<keyof ExportShape, unknown>> | null;
  try {
    d = JSON.parse(text);
  } catch {
    return "invalid";
  }
  if (!d || !Array.isArray(d.roasts)) return "invalid";
  if (typeof d.v === "number" && d.v > 2) return "newer";
  return {
    roasts: d.roasts,
    beans: Array.isArray(d.beans) ? d.beans : undefined,
    devices: Array.isArray(d.devices) && d.devices.length ? d.devices : undefined,
    wishlist: list(d.wishlist),
    blends: list(d.blends),
    brews: list(d.brews),
    coachNotes: list(d.coachNotes),
  };
}
