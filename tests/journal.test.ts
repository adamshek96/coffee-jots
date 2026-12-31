import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db, deleteRoast, loadAll, replaceJournal } from "../src/db";
import { buildExport, readExport } from "../src/lib/journal";
import type { ImportedJournal } from "../src/types";
import { roast, v2 } from "./sample";

const fixtures = import.meta.glob("../fixtures/coffee-jots-*.json", { eager: true, query: "?raw", import: "default" });

function read(text: string): ImportedJournal {
  const d = readExport(text);
  if (typeof d === "string") throw new Error(d);
  return d;
}

/** File -> database -> file, the whole way a restore and a backup travel. */
async function roundTrip(text: string) {
  const d = read(text);
  await replaceJournal({ ...d, beans: d.beans!, devices: d.devices! });
  const back = await loadAll();
  return JSON.parse(JSON.stringify(buildExport({ ...back, wishlist: d.wishlist })));
}

const byId = <T extends { id: string }>(xs: T[]) => [...xs].sort((a, b) => a.id.localeCompare(b.id));

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe("backup files", () => {
  it("round-trips a version 2 file through the database", async () => {
    const out = await roundTrip(JSON.stringify(v2));
    expect({ ...out, exportedAt: v2.exportedAt }).toEqual(v2);
  });

  it("reads version 1, and writes version 2 with every array present", async () => {
    const v1 = { v: 1, exportedAt: "x", roasts: [roast], beans: v2.beans, devices: v2.devices, wishlist: [] };
    const out = await roundTrip(JSON.stringify(v1));
    expect(out.v).toBe(2);
    expect(out.roasts).toEqual([roast]);
    expect([out.blends, out.brews, out.coachNotes]).toEqual([[], [], []]);
  });

  it("leaves beans and devices absent when the file has none", () => {
    const d = read(JSON.stringify({ v: 1, roasts: [], devices: [] }));
    expect(d.beans).toBeUndefined();
    expect(d.devices).toBeUndefined();
  });

  it("refuses files it can't fully read", () => {
    expect(readExport("not json")).toBe("invalid");
    expect(readExport("null")).toBe("invalid");
    expect(readExport('{"v":2}')).toBe("invalid");
    expect(readExport('{"v":3,"roasts":[]}')).toBe("newer");
  });
});

describe("brews table", () => {
  it("finds brews by any roast in them, and keeps them when the roast goes", async () => {
    await roundTrip(JSON.stringify(v2));
    const ids = async (roastId: string) => (await db.brews.where("roastIds").equals(roastId).primaryKeys()).sort();
    expect(await ids("r1000")).toEqual(["w1", "w2"]);
    expect(await ids("r2000")).toEqual(["w2"]);
    await deleteRoast("r2000");
    expect(await ids("r2000")).toEqual(["w2"]);
  });
});

describe.skipIf(!Object.keys(fixtures).length)("real exports in fixtures/", () => {
  it.each(Object.entries(fixtures))("%s round-trips", async (_, text) => {
    const src = JSON.parse(text as string);
    const out = await roundTrip(text as string);
    for (const k of ["roasts", "beans", "devices"] as const) expect(byId(out[k])).toEqual(byId(src[k]));
    for (const k of ["blends", "brews", "coachNotes"] as const) expect(byId(out[k])).toEqual(byId(src[k] || []));
    expect(out.wishlist).toEqual(src.wishlist);
  });
});
