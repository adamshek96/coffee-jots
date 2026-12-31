import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { CoffeeBag } from "../components/CoffeeBag";
import { Stamp } from "../components/Stamp";
import { bagArtFor } from "../lib/bagArt";
import { avg, lossPct, originStamps, stampify, STAMP_COLORS, wheelGeom } from "../lib/calc";
import { C, FAMILIES, GHOST_ORIGINS, MONO } from "../lib/constants";
import { levelColor } from "../components/objects";
import { haptic } from "../lib/haptics";
import { ORIGIN_LORE } from "../lib/originLore";
import { useStore } from "../store";
import type { Roast } from "../types";
import { callName, day, DAY, many, no, oldestFirst, palate, said, topRoasts, trails } from "./data";

const TABS = [
  ["Places", "#A9613A"],
  ["Taste", "#7A5230"],
  ["Days", "#575618"],
  ["Best", "#3B4A6B"],
  ["Hand", "#4A6B3B"],
] as const;

/** Where you left the book, for as long as the app is open. */
let left = 0;

/** Direction one: the passport is the front page, and every insight is a page in it. */
export function PassportBook() {
  const [at, setAt] = useState(left);
  const [drag, setDrag] = useState(0);
  const from = useRef<{ x: number; w: number } | null>(null);
  const go = (k: number) => {
    const n = Math.max(0, Math.min(TABS.length - 1, k));
    if (n !== at) haptic("detent");
    left = n;
    setAt(n);
  };
  const pages = [<Places key="p" />, <Taste key="t" />, <Days key="d" />, <Best key="b" on={at === 3} />, <Hand key="h" />];

  const end = () => {
    if (!from.current) return;
    from.current = null;
    if (drag < -0.16) go(at + 1);
    if (drag > 0.16) go(at - 1);
    setDrag(0);
  };

  return (
    <div>
      <div className="bookTabs" role="tablist" aria-label="Pages">
        {TABS.map(([t, c], k) => (
          <button key={t} role="tab" aria-selected={k === at} onClick={() => go(k)} style={{ "--c": c } as React.CSSProperties}>
            {t}
          </button>
        ))}
      </div>
      <div
        className="book"
        onPointerDown={(e) => {
          // The bag has its own drag: turning it must not turn the page.
          if ((e.target as Element).closest("canvas")) return;
          from.current = { x: e.clientX, w: e.currentTarget.clientWidth };
        }}
        onPointerMove={(e) => {
          if (from.current) setDrag((e.clientX - from.current.x) / from.current.w);
        }}
        onPointerUp={end}
        onPointerLeave={end}
        onPointerCancel={() => {
          from.current = null;
          setDrag(0);
        }}
      >
        {pages.map((p, k) => {
          const pull = k === at && drag < 0 && at < pages.length - 1 ? drag : k === at - 1 && drag > 0 ? drag - 1 : null;
          const deg = pull != null ? pull * 150 : k < at ? -150 : 0;
          const shown = Math.abs(k - at) <= 1;
          return (
            <div
              key={k}
              className="leaf"
              role="tabpanel"
              aria-label={TABS[k][0]}
              data-turned={k !== at}
              // React 18 has no `inert` prop, only the attribute.
              {...{ inert: k === at ? undefined : "" }}
              style={{
                zIndex: 10 - k,
                transform: `rotateY(${deg}deg)`,
                visibility: shown ? "visible" : "hidden",
                transition: pull != null ? "none" : "transform 520ms cubic-bezier(.4,.1,.2,1)",
              }}
            >
              {shown ? p : null}
              <span className="no">{k + 1}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Head({ h, children }: { h: string; children?: ReactNode }) {
  return (
    <>
      <h2 className="cxH">{h}</h2>
      {children ? <div className="cxSub">{children}</div> : null}
    </>
  );
}

/** Three across, on whatever phone this is. */
const INK = Math.min(104, Math.floor((Math.min(window.innerWidth, 430) - 74) / 3));
const TILT = [3, -4, 2, -3, 5, -2, 4, -5, 1];

function Places() {
  const { st, toggleWishlist } = useStore();
  const stamps = useMemo(() => originStamps(st.roasts), [st.roasts]);
  const [open, setOpen] = useState<string | null>(null);
  const have = new Set(stamps.map((s) => s.origin.toLowerCase()));
  const inked = stamps.slice(-9);
  const ghosts = GHOST_ORIGINS.filter((o) => !have.has(o.toLowerCase())).slice(0, Math.max(0, 9 - inked.length));
  const newest = stamps[stamps.length - 1];
  const rs = open ? st.roasts.filter((r) => (r.origin || "").trim().toLowerCase() === open.toLowerCase()) : [];
  const i = stamps.findIndex((s) => s.origin === open);
  const wants = st.settings.wishlist.filter((o) => !have.has(o.toLowerCase()));
  const rated = rs.map((r) => r.rating).filter((x): x is number => !!x);
  const loss = rs.map(lossPct).filter((x): x is number => x != null);

  return (
    <>
      <Head h={stamps.length ? `${many(stamps.length, "country", "countries")} in your cup so far` : "Your first stamp is waiting"}>
        {newest ? `Newest is ${newest.origin}, ${day(newest.firstTs!)}. Tap a stamp to open its page.` : "Roast a bean with an origin set and it lands here."}
      </Head>
      <div className="stampGrid">
        {inked.map((s, k) => (
          <button key={s.origin} aria-label={`${s.origin}, ${many(s.count || 0, "roast")}`} onClick={() => setOpen(s.origin)}>
            <div className="cjStamp" style={{ animationDelay: `${k * 90}ms`, translate: `0 ${TILT[k]}px` }}>
              <Stamp s={stampify(s, stamps.indexOf(s), INK, false)} showDate />
            </div>
          </button>
        ))}
        {ghosts.map((o, k) => {
          const on = st.settings.wishlist.includes(o);
          const s = stampify({ origin: o }, k, INK, true);
          return (
            <button key={o} aria-label={`${o}, not roasted yet`} aria-pressed={on} onClick={() => toggleWishlist(o)}>
              <Stamp s={{ ...s, c: on ? C.rust : "#6F6757", top: on ? "ON THE LIST" : "TO ROAST", mid: on ? "✓" : "?" }} />
            </button>
          );
        })}
      </div>
      {ghosts.length ? (
        <div className="cxSub" style={{ marginTop: "auto", paddingRight: 26 }}>
          {wants.length ? `On your buy list: ${wants.join(", ")}.` : "Tap a dashed one to put it on your buy list."}
        </div>
      ) : null}
      {open ? (
        <div className="visa" style={{ "--c": STAMP_COLORS[i % STAMP_COLORS.length] } as React.CSSProperties}>
          <button className="x" aria-label="Close" onClick={() => setOpen(null)}>
            ✕
          </button>
          <h3 className="cxH" style={{ fontSize: 21 }}>
            {open}
          </h3>
          <div className="cxSub">{[...new Set(rs.map(callName))].join(", ")}</div>
          <div className="facts">
            <div>
              <b>{rs.length}</b>
              <span>{rs.length === 1 ? "roast" : "roasts"}</span>
            </div>
            <div>
              <b>{rated.length ? avg(rated)!.toFixed(1) + "★" : "–"}</b>
              <span>average</span>
            </div>
            <div>
              <b>{loss.length ? avg(loss)!.toFixed(1) + "%" : "–"}</b>
              <span>weight loss</span>
            </div>
          </div>
          {ORIGIN_LORE[open.toLowerCase()] ? (
            <p style={{ margin: "11px 0 0", fontSize: 14, lineHeight: 1.45 }}>{ORIGIN_LORE[open.toLowerCase()].hook}</p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function Taste() {
  const { st } = useStore();
  const p = useMemo(() => palate(st.roasts, st.beans), [st.roasts, st.beans]);
  const top = Object.entries(p).sort((a, b) => b[1] - a[1]);
  const [pick, setPick] = useState<string | null>(null);
  const word = (n: string) => (n === "Nutty/Cocoa" ? "nutty" : n.toLowerCase());
  if (top.length < 2) return <Head h="Your taste shows up here">Set the flavors on a bean and this page draws itself.</Head>;
  const missing = FAMILIES.filter((f) => !p[f.name]).map((f) => word(f.name));
  const beans = pick ? st.beans.filter((b) => b.flavors?.[pick]) : [];
  const g = wheelGeom(Object.fromEntries(top));

  return (
    <>
      <Head h={`Your cup leans ${word(top[0][0])} and ${word(top[1][0])}`}>
        {missing.length ? `Nothing ${missing.slice(0, 2).join(" or ")} yet.` : "You've had a bit of everything."}
      </Head>
      <svg viewBox="4 10 192 178" style={{ width: "100%", height: 210, margin: "2px 0 0" }} aria-hidden="true">
        {g.rings.map((r, i) => (
          <polygon key={i} points={r.pts} fill="none" stroke={C.hair} strokeWidth={0.7} />
        ))}
        {g.spokes.map((s, i) => (
          <line key={i} x1={100} y1={100} x2={s.x} y2={s.y} stroke={C.hair} strokeWidth={0.7} />
        ))}
        <polygon className="cjFadeInScale" style={{ transformOrigin: "100px 100px" }} points={g.poly} fill="rgba(169,97,58,.24)" stroke={C.rust} strokeWidth={2} strokeLinejoin="round" />
        {g.tips.map((t, i) => (
          <text key={i} x={t.x} y={t.y} textAnchor={+t.x > 110 ? "start" : +t.x < 90 ? "end" : "middle"} dx={+t.x > 110 ? -7 : +t.x < 90 ? 7 : 0} fontSize={9.4} fontWeight={600} fill={t.op === 1 ? C.ink : C.muted}>
            {FAMILIES[i].name.split("/")[0]}
          </text>
        ))}
        {g.vertexDots.map((d, i) => (
          <circle key={i} cx={d.x} cy={d.y} r={FAMILIES[i].name === pick ? 5.6 : p[FAMILIES[i].name] ? 3.6 : 1.6} fill={d.c} stroke={C.paperLight} />
        ))}
      </svg>
      <div>
        {(pick ? top.filter(([n]) => n === pick) : top.slice(0, 4)).map(([n, v]) => (
          <button key={n} className="famRow" aria-expanded={pick === n} onClick={() => setPick(pick === n ? null : n)}>
            <span style={{ width: 11, height: 11, borderRadius: "50%", background: FAMILIES.find((f) => f.name === n)!.c }} />
            <span style={{ width: 102, fontWeight: 600 }}>{n}</span>
            <span style={{ flex: 1, height: 7, borderRadius: 4, background: "rgba(122,113,95,.2)" }}>
              <span style={{ display: "block", height: "100%", borderRadius: 4, width: `${(v / 5) * 100}%`, background: FAMILIES.find((f) => f.name === n)!.c }} />
            </span>
            <span style={{ fontFamily: MONO, fontSize: 13, width: 26, textAlign: "right" }}>{v.toFixed(1)}</span>
          </button>
        ))}
        {pick ? (
          <div className="cxSub" style={{ paddingRight: 20 }}>
            From {beans.map((b) => callName({ beanName: b.name, origin: b.origin })).join(", ")}.
          </div>
        ) : null}
      </div>
    </>
  );
}

const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const CAL_WEEKS = 17;

function Days() {
  const { st, set } = useStore();
  const all = oldestFirst(st.roasts);
  const [pick, setPick] = useState<number | null>(null);
  if (!all.length) return <Head h="Every roast gets a dot here" />;
  const by = new Map<number, Roast[]>();
  all.forEach((r) => by.set(midnight(r.createdAt), [...(by.get(midnight(r.createdAt)) || []), r]));
  const last = new Date(midnight(all[all.length - 1].createdAt));
  const sunday = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  const lastWeek = sunday(last);
  const firstWeek = sunday(new Date(all[0].createdAt));
  const span = Math.round((lastWeek.getTime() - firstWeek.getTime()) / (7 * DAY)) + 1;
  const weeks = Math.min(CAL_WEEKS, Math.max(span, 12));
  const cols = Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => new Date(lastWeek.getFullYear(), lastWeek.getMonth(), lastWeek.getDate() - (weeks - 1 - w) * 7 + d)),
  );
  const mo: Record<string, number> = {};
  all.forEach((r) => {
    const k = new Date(r.createdAt).toLocaleDateString(undefined, { month: "long" });
    mo[k] = (mo[k] || 0) + 1;
  });
  const big = Object.entries(mo).sort((a, b) => b[1] - a[1])[0];
  let gap = 0;
  all.forEach((r, i) => i && (gap = Math.max(gap, Math.round((r.createdAt - all[i - 1].createdAt) / DAY))));
  const sel = pick ?? last.getTime();
  const on = by.get(sel) || [];

  return (
    <>
      <Head h={`${big[0]} was your big month: ${many(big[1], "roast")}`}>
        {many(all.length, "roast")} since {day(all[0].createdAt)}
        {gap >= 14 ? `, with one quiet stretch of ${gap} days.` : "."}
      </Head>
      <div className="cal" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {cols.map((c, w) => {
          const turn = w === 0 || c[0].getMonth() !== cols[w - 1][0].getMonth();
          return [
            <span key={"m" + w}>{turn && !(w === 0 && cols[1]?.[0].getMonth() !== c[0].getMonth()) ? c[0].toLocaleDateString(undefined, { month: "short" }) : ""}</span>,
            ...c.map((d) => {
              const rs = by.get(d.getTime());
              return rs ? (
                <button
                  key={d.getTime()}
                  aria-label={`${day(d.getTime())}, ${many(rs.length, "roast")}`}
                  aria-pressed={sel === d.getTime()}
                  onClick={() => setPick(d.getTime())}
                  style={{ background: levelColor(rs[rs.length - 1].roastLevel) }}
                >
                  {rs.length > 1 ? rs.length : ""}
                </button>
              ) : (
                <i key={d.getTime()} />
              );
            }),
          ];
        })}
      </div>
      <div style={{ marginTop: 14 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>{day(sel)}</div>
        {on.slice(0, 2).map((r) => (
          <button key={r.id} className="famRow" onClick={() => set({ screen: "detail", detailId: r.id, compareId: null })} style={{ alignItems: "flex-start" }}>
            <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 13.5, width: 34, lineHeight: "20px" }}>{no(r)}</span>
            <span style={{ flex: 1, lineHeight: "20px" }}>
              <b style={{ fontWeight: 600 }}>{callName(r)}</b>
              {r.rating ? ` ${r.rating}★` : ""}
              <span style={{ display: "block", color: C.muted, fontSize: 13.5, lineHeight: 1.35 }}>{said(r, on.length > 1 ? 58 : 110) || r.roastLevel}</span>
            </span>
            <span style={{ color: C.muted }}>→</span>
          </button>
        ))}
      </div>
    </>
  );
}

function Best({ on }: { on: boolean }) {
  const { st, set } = useStore();
  const top = topRoasts(st.roasts);
  const [id, setId] = useState<string | null>(null);
  if (!top.length) return <Head h="Your best roast goes here">Rate a roast and it moves in.</Head>;
  const r = top.find((x) => x.id === id) || top[0];
  const only = top.filter((x) => x.rating === top[0].rating).length === 1;
  const h = r === top[0] ? (only ? `Batch ${r.batch || 1} is your only ${r.rating}★` : `Batch ${r.batch || 1}, your latest ${r.rating}★`) : `Batch ${r.batch || 1}, ${r.rating}★`;
  return (
    <>
      <Head h={h}>
        {callName(r)}, {r.roastLevel ? r.roastLevel + ", " : ""}
        {day(r.createdAt)}
      </Head>
      <div style={{ height: 200, marginTop: 4 }}>
        {on ? <CoffeeBag art={bagArtFor(st.settings.profile, r)} height={200} reach={1.4} face="back" label={`The bag for batch ${r.batch || 1}`} /> : null}
      </div>
      {said(r) ? <div className="quote">“{said(r, 88)}”</div> : null}
      <button className="linkish" onClick={() => set({ screen: "detail", detailId: r.id, compareId: null })} style={{ margin: 0, padding: "10px 0" }}>
        Open this roast
      </button>
      <div className="noScrollbar" onPointerDown={(e) => e.stopPropagation()} style={{ display: "flex", gap: 6, overflowX: "auto", margin: "auto -16px 14px", padding: "0 16px" }}>
        {top.slice(0, 12).map((x) => (
          <button
            key={x.id}
            aria-pressed={x === r}
            onClick={() => setId(x.id)}
            style={{
              flexShrink: 0,
              height: 44,
              padding: "0 11px",
              borderRadius: 11,
              border: `1px solid ${x === r ? C.compare : C.hair}`,
              background: x === r ? C.compare : "transparent",
              color: x === r ? C.cream : C.ink,
              fontFamily: MONO,
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {no(x)} {x.rating}★
          </button>
        ))}
      </div>
    </>
  );
}

function Hand() {
  const { st, set } = useStore();
  const [at, setAt] = useState<{ row: number; i: number } | null>(null);
  const rows = useMemo(() => trails(st.roasts), [st.roasts]);
  if (!rows.length) return <Head h="Is your hand getting steadier?">This page starts at 20 roasts, so there's a before and an after.</Head>;
  const better = rows.filter((r) => r.last < r.first);
  const h = better.length === rows.length ? "Your hand is getting steadier" : better.length ? `Steadier on ${better.map((r) => r.label.toLowerCase()).join(" and ")}` : "Still finding your range";
  return (
    <>
      <Head h={h}>How far apart your last 10 roasts landed, against your first 10.</Head>
      <div style={{ display: "flex", flexDirection: "column", gap: 13, marginTop: 14 }}>
        {rows.map((t, row) => {
          const v = t.pts.map((p) => p.v);
          const lo = Math.min(...v);
          const hi = Math.max(...v);
          const X = (i: number) => 5 + (i / (v.length - 1)) * 316;
          const Y = (n: number) => 6 + (1 - (n - lo) / (hi - lo || 1)) * 42;
          const box = (a: number, b: number, c: string) => {
            const s = v.slice(a, b);
            const y = Y(Math.max(...s));
            return <rect x={X(a) - 5} y={y - 5} width={X(b - 1) - X(a) + 10} height={Y(Math.min(...s)) - y + 10} rx={7} fill={c} opacity={0.22} />;
          };
          const p = at?.row === row ? t.pts[at.i] : null;
          return (
            <div key={t.label}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, gap: 8 }}>
                <b style={{ fontWeight: 700 }}>{t.label}</b>
                <span style={{ fontFamily: MONO, fontSize: 13 }}>
                  {p ? `${no(p.r)} ${t.show(p.v)}` : `${t.gap(t.last)}, was ${t.gap(t.first)}`}
                </span>
              </div>
              <svg
                viewBox="0 0 326 54"
                style={{ width: "100%", display: "block", marginTop: 3, touchAction: "pan-y", cursor: "pointer" }}
                role="img"
                aria-label={`${t.label}: last ten within ${t.gap(t.last)}, first ten within ${t.gap(t.first)}`}
                onClick={(e) => {
                  const b = e.currentTarget.getBoundingClientRect();
                  const x = ((e.clientX - b.left) / b.width) * 326;
                  setAt({ row, i: Math.max(0, Math.min(v.length - 1, Math.round(((x - 5) / 316) * (v.length - 1)))) });
                }}
              >
                {box(0, 10, C.faint)}
                {box(v.length - 10, v.length, C.olive)}
                {v.map((n, i) => (
                  <circle key={i} cx={X(i)} cy={Y(n)} r={at?.row === row && at.i === i ? 5.5 : 3.4} fill={i >= v.length - 10 ? C.olive : i < 10 ? C.faint : "#A39B8B"} />
                ))}
              </svg>
            </div>
          );
        })}
      </div>
      <button className="linkish" style={{ margin: "auto 0 0" }} onClick={() => set({ screen: "analytics" })}>
        See every chart
      </button>
    </>
  );
}
