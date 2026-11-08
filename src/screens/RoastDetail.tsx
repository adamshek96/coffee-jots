import { useEffect, useMemo, useState } from "react";
import { StaticWheel, WheelChips } from "../components/FlavorWheel";
import { S, ScreenHeader } from "../components/ui";
import { ClayObject } from "../components/ClayObject";
import { CoffeeBag } from "../components/CoffeeBag";
import { bagArtFor } from "../lib/bagArt";
import {
  avg,
  crackDuration,
  curveFor,
  devPct,
  devWindow,
  dirArrow,
  fmt,
  fmtSigned,
  heatMarksOf,
  lossPct,
  readings,
} from "../lib/calc";
import { buildPopper, tunePopper } from "../lib/models/popper";
import { C, KEYS, LEVELS, MONO, MS, PHASE, SHADES } from "../lib/constants";
import { useStore } from "../store";

export function RoastDetail() {
  const { st, set } = useStore();
  const r = st.roasts.find((x) => x.id === st.detailId);
  // Declared before the early return below — a hook can't come after one.
  const [autoCmpOff, setAutoCmpOff] = useState(false);
  const [curveOpen, setCurveOpen] = useState(false);
  const profile = st.settings.profile;
  const bagArt = useMemo(
    () => bagArtFor(profile, r || null),
    [profile.bagColor, profile.bagColor2, profile.bagPattern, profile.roastery, profile.displayName, r],
  );
  useEffect(() => {
    // roast vanished (e.g. restore) — bounce home
    if (!r) set({ screen: "home", detailId: null });
  }, [r, set]);
  if (!r) return null;

  // The sticker peels back to this — a compact profile, not a repeat of the
  // full watts-curve card further down the page.
  const cg = curveFor(r);
  const sameBean = st.roasts.filter((x) => x.beanName === r.beanName && x.id !== r.id);
  const beanDevs = sameBean.map(devPct).filter((x): x is number => x != null);
  const thisDev = devPct(r);
  const devCompare =
    thisDev != null && beanDevs.length >= 2
      ? `Development ran ${Math.round(thisDev)}% here, against ${Math.round(avg(beanDevs)!)}% typical for this bean across ${beanDevs.length} other roasts.`
      : null;

  const ev = r.events || {};
  const LV = LEVELS.find((x) => x.name === r.roastLevel);
  // Milestones and heat marks on one line, in the order they happened.
  const pts = readings(r);
  const hasCurve = pts.length >= 2;
  const dropT = ev.drop ? ev.drop.t : r.durationSec || (pts.length ? pts[pts.length - 1].t : 0);

  let curvePath = "";
  let curveDots: { x: string; y: string; tag: string; mark: boolean; tl: string; tagShift: string }[] = [];
  let comparePath: string | null = null;
  let shadeSegs: { left: string; w: string; c: string }[] = [];
  let yTicks: { topPct: string; label: string }[] = [];
  let phaseRects: { left: string; w: string; fill: string }[] = [];
  // The dial's own shape, as a staircase — the recipe you actually ran, the
  // same thing "preheat on 4, drop to 3, up to 5 at browning" was describing
  // in prose before there was anywhere to draw it.
  let dialPath = "";
  const dw = devWindow(r);
  const marks = heatMarksOf(r);
  // Where the heat sat at the moment that decided the roast.
  const dialAt = ev.fc?.dial ?? ev.charge?.dial ?? null;
  const dialMax = st.devices.find((d) => d.name === r.deviceName)?.heatMax || 7;

  // Comparison defaults to the batch you ran right before this one — the
  // thing your own notes kept reaching for ("at dial 4 1000 is the way to
  // go") was always a comparison against last time, not against a batch you
  // had to go pick. An explicit tap on another batch overrides it; tapping
  // the auto-picked one off is its own small bit of state, since re-tapping
  // compareId back to null would just land you on the same auto pick again.
  const sibs = st.roasts.filter((x) => x.beanName === r.beanName && x.id !== r.id && x.events && x.events.drop);
  const autoCmp =
    !st.compareId && !autoCmpOff
      ? sibs.filter((s) => s.createdAt < r.createdAt).sort((a, b) => b.createdAt - a.createdAt)[0] || null
      : null;
  const effectiveCmpId = st.compareId || autoCmp?.id || null;
  const cmpR = effectiveCmpId ? st.roasts.find((x) => x.id === effectiveCmpId) : null;

  if (hasCurve) {
    const maxT = dropT || pts[pts.length - 1].t || 1;
    // A preheat tap sits at negative time, so the x-domain starts at min(0, t).
    const minT = Math.min(0, ...pts.map((p) => p.t));
    const spanT = maxT - minT || 1;
    const ws = pts.map((p) => p.watts);
    let lo = Math.min(...ws);
    let hi = Math.max(...ws);
    const span = Math.max(40, hi - lo);
    // Neither watts nor a probe reading goes below zero, so the axis doesn't.
    lo = Math.max(0, Math.floor((lo - span * 0.18) / 10) * 10);
    hi = Math.ceil((hi + span * 0.18) / 10) * 10;
    const X = (t: number) => 4 + ((t - minT) / spanT) * 92;
    const Y = (w: number) => 8 + (1 - (w - lo) / (hi - lo)) * 84;
    curvePath = pts.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(2) + "," + Y(p.watts).toFixed(2)).join(" ");
    const TAGS: Record<string, string> = {
      preheat: "PH",
      charge: "CH",
      yellowing: "YE",
      browning: "BR",
      fc: "FC",
      fcEnds: "FE",
      sc: "SC",
      cooling: "CO",
      drop: "DR",
    };
    let lastLabel = -99;
    let lastTag = -99;
    let tagAlt = false;
    curveDots = pts.map((p) => {
      const xp = X(p.t);
      const showTl = xp - lastLabel >= 9;
      if (showTl) lastLabel = xp;
      if (xp - lastTag < 8) tagAlt = !tagAlt;
      else tagAlt = false;
      lastTag = xp;
      return {
        x: xp.toFixed(2),
        y: Y(p.watts).toFixed(2),
        tag: p.key ? TAGS[p.key] : "",
        mark: p.key === null,
        tl: showTl ? fmtSigned(p.t) : "",
        tagShift: tagAlt ? "-320%" : "-190%",
      };
    });
    if (cmpR) {
      const cpts = (KEYS.map((k) => cmpR.events[k] || null).filter(Boolean) as { t: number; watts: number }[]).sort(
        (a, b) => a.t - b.t,
      );
      comparePath = cpts
        .map(
          (p, i) =>
            (i ? "L" : "M") +
            X(Math.min(p.t, maxT)).toFixed(2) +
            "," +
            Y(Math.max(lo, Math.min(hi, p.watts))).toFixed(2),
        )
        .join(" ");
    }
    // Prefer the free-running observation timeline; fall back to the per-event
    // shades that roasts logged before observations existed still carry.
    const shadeObs = (r.observations || []).filter((o) => o.shade != null).sort((x, y) => x.t - y.t);
    if (shadeObs.length) {
      shadeObs.forEach((o, i) => {
        const t1 = shadeObs[i + 1] ? shadeObs[i + 1].t : dropT;
        shadeSegs.push({
          left: X(o.t).toFixed(2),
          w: (X(t1) - X(o.t)).toFixed(2),
          c: SHADES[o.shade!].c,
        });
      });
    } else {
      const kk = KEYS.filter((k) => ev[k]).sort((a, b) => ev[a]!.t - ev[b]!.t);
      kk.forEach((k, i) => {
        const e = ev[k]!;
        const nxt = kk[i + 1] ? ev[kk[i + 1]]! : null;
        if (e.shade == null) return;
        // Share the curve's x-mapping so the strip lines up when a preheat
        // point pushes the domain negative.
        shadeSegs.push({
          left: X(e.t).toFixed(2),
          w: (X(nxt ? nxt.t : dropT) - X(e.t)).toFixed(2),
          c: SHADES[e.shade].c,
        });
      });
    }
    const mid = Math.round((lo + hi) / 2 / 10) * 10;
    yTicks = [hi, mid, lo].map((w) => ({ topPct: Y(w).toFixed(2), label: String(w) }));
    const rects: { left: number; w: number; fill: string }[] = [];
    if (ev.yellowing) rects.push({ left: X(0), w: X(ev.yellowing.t) - X(0), fill: PHASE.drying + "2E" });
    if (ev.yellowing && ev.fc)
      rects.push({ left: X(ev.yellowing.t), w: X(ev.fc.t) - X(ev.yellowing.t), fill: PHASE.maillard + "2E" });
    if (dw) rects.push({ left: X(dw.start), w: X(dw.end) - X(dw.start), fill: PHASE.development + "2E" });
    phaseRects = rects.map((x) => ({ left: x.left.toFixed(2), w: x.w.toFixed(2), fill: x.fill }));

    // dial staircase, sharing the main curve's X-mapping so the two lines
    // stay lined up — the same X() this card already built for the watts path.
    if (dialMax > 1) {
      const dialPts = pts.filter((p): p is typeof p & { dial: number } => p.dial != null);
      if (dialPts.length >= 2) {
        const Yd = (d: number) => (1 - (d - 1) / (dialMax - 1)) * 100;
        const segs: string[] = [`M${X(dialPts[0].t).toFixed(2)},${Yd(dialPts[0].dial).toFixed(2)}`];
        for (let i = 1; i < dialPts.length; i++) {
          const prevD = dialPts[i - 1].dial;
          segs.push(`L${X(dialPts[i].t).toFixed(2)},${Yd(prevD).toFixed(2)}`);
          segs.push(`L${X(dialPts[i].t).toFixed(2)},${Yd(dialPts[i].dial).toFixed(2)}`);
        }
        // hold the last reading out to where the curve ends
        segs.push(`L${X(maxT).toFixed(2)},${Yd(dialPts[dialPts.length - 1].dial).toFixed(2)}`);
        dialPath = segs.join(" ");
      }
    }
  }

  const phases: { key: string; label: string; d: number }[] = [];
  if (ev.yellowing) phases.push({ key: "drying", label: "Drying", d: ev.yellowing.t });
  if (ev.yellowing && ev.fc) phases.push({ key: "maillard", label: "Maillard", d: ev.fc.t - ev.yellowing.t });
  if (dw) phases.push({ key: "development", label: "Development", d: dw.seconds });
  const pTotal = phases.reduce((x, p) => x + p.d, 0) || 1;

  const sumRows: { k: string; v: string }[] = [
    { k: "Batch", v: "#" + (r.batch || 1) },
    { k: "Duration", v: fmt(r.durationSec || dropT) },
    {
      k: "Green → roasted",
      v: r.greenWeight + "g → " + (typeof r.roastedWeight === "number" ? r.roastedWeight + "g" : "—"),
    },
  ];
  if (r.preheatSec) sumRows.push({ k: "Preheat", v: fmt(r.preheatSec) + " before charge" });
  const crackSec = crackDuration(r);
  if (crackSec != null) sumRows.push({ k: "Crack duration", v: fmt(crackSec) });
  const loss = lossPct(r);
  if (loss != null) sumRows.push({ k: "Weight loss", v: loss.toFixed(1) + "%" });
  if (r.roastLevel) sumRows.push({ k: "Roast level", v: r.roastLevel });
  if (r.evenness) sumRows.push({ k: "Evenness", v: r.evenness + "/5" });
  if (r.rating) sumRows.push({ k: "Performance", v: r.rating + "/5" });
  sumRows.push({ k: "Roaster", v: r.deviceName || "Popper" });
  if (r.origin) sumRows.push({ k: "Origin", v: r.origin });
  if (r.process) sumRows.push({ k: "Process", v: r.process });

  const devPctOf = (x: typeof r) => {
    const p = devPct(x);
    return p != null ? p + "%" : "—";
  };
  const lossOf = (x: typeof r) => {
    const l = lossPct(x);
    return l != null ? l.toFixed(1) + "%" : "—";
  };

  // Tasting profile belongs to the bean now; older roasts still carry their own.
  const bean = st.beans.find((b) => b.id === r.beanId || b.name === r.beanName);
  const flavors = bean?.flavors && Object.keys(bean.flavors).length ? bean.flavors : r.flavors || {};
  const hasFlavor = Object.keys(flavors).some((k) => flavors[k]);
  const shadeObs = (r.observations || []).filter((o) => o.shade != null || o.sound);

  return (
    <div>
      <ScreenHeader
        title="Roast details"
        onBack={() => set({ screen: "home" })}
        right={
          <div style={{ display: "flex", gap: 7, flexShrink: 0 }}>
            <button
              onClick={() => set({ screen: "roastEdit", roastDraft: { ...r } })}
              className="pressS"
              style={{
                height: 40,
                padding: "0 13px",
                borderRadius: 12,
                border: `1px solid ${C.hair}`,
                background: C.card,
                color: C.ink,
                fontFamily: MONO,
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "0.06em",
                cursor: "pointer",
              }}
            >
              EDIT
            </button>
            <button
              onClick={() => set({ screen: "share", shareKind: "roast", shareId: r.id })}
              className="pressS"
              style={{
                height: 40,
                padding: "0 14px",
                borderRadius: 12,
                border: `1px solid ${C.olive}`,
                background: C.olive,
                color: C.cream,
                fontFamily: MONO,
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "0.06em",
                cursor: "pointer",
              }}
            >
              SHARE
            </button>
          </div>
        }
      />

      {/* the bag this batch came in, label side out */}
      <div style={{ ...S.card, padding: "10px 12px 14px", marginBottom: 12 }}>
        <CoffeeBag
          art={bagArt}
          height={300}
          face="back"
          label={`Your coffee bag, back label printed with batch ${r.batch || 1} of ${r.beanName}. Tap to peel back the roast profile.`}
          onTap={() => setCurveOpen((o) => !o)}
        />
        <div style={{ ...S.mono9, textAlign: "center" }}>drag to turn it over · tap the sticker for the profile</div>

        {curveOpen && cg ? (
          <div
            key={r.id}
            className="cjPeel"
            style={{
              marginTop: 10,
              paddingTop: 12,
              borderTop: `1px solid ${C.hair}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={S.sectionLabel}>Roast profile</div>
              <button
                onClick={() => setCurveOpen(false)}
                style={{ border: "none", background: "none", color: C.muted, fontSize: 16, cursor: "pointer", padding: 2, lineHeight: 1 }}
                aria-label="Close roast profile"
              >
                ✕
              </button>
            </div>
            <div style={{ position: "relative", height: 130, marginTop: 10 }}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
                <path
                  d={cg.path}
                  style={{ fill: "none", stroke: C.rust, strokeWidth: 2.4, strokeLinejoin: "round", strokeLinecap: "round", vectorEffect: "non-scaling-stroke" }}
                />
              </svg>
              {cg.dots.map((d, i) => (
                <div
                  key={i}
                  style={{
                    position: "absolute",
                    left: d.x + "%",
                    top: d.y + "%",
                    transform: "translate(-50%,-50%)",
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: C.paperLight,
                    border: `2px solid ${C.rust}`,
                  }}
                />
              ))}
            </div>
            <div style={{ display: "flex", height: 8, marginTop: 6, borderRadius: 3, overflow: "hidden" }}>
              {cg.shadeSegs.map((s, i) => (
                <div key={i} style={{ width: s.w + "%", background: s.c }} />
              ))}
            </div>
            <div style={{ fontSize: 12.5, color: C.muted, marginTop: 10, lineHeight: 1.5 }}>
              {devCompare || `${(r.axis || "watts") + " over time"} — not enough other roasts of this bean yet to compare.`}
            </div>
          </div>
        ) : null}
      </div>

      {/* title card */}
      <div style={{ ...S.card, textAlign: "center" }}>
        <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{r.beanName}</div>
        <div style={{ fontFamily: MONO, fontSize: 11, color: C.muted, marginTop: 4 }}>
          {new Date(r.createdAt).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        </div>
        <div style={{ display: "flex", justifyContent: "center", gap: 7, marginTop: 10, flexWrap: "wrap" }}>
          <span
            style={{
              fontFamily: MONO,
              fontSize: 11,
              padding: "4px 10px",
              borderRadius: 999,
              background: C.olive,
              color: C.cream,
              fontWeight: 700,
            }}
          >
            Batch {r.batch || 1}
          </span>
          {r.label ? (
            <span
              style={{
                fontFamily: MONO,
                fontSize: 11,
                padding: "4px 10px",
                borderRadius: 999,
                background: C.rust + "22",
                color: C.rust,
                fontWeight: 700,
              }}
            >
              {r.label}
            </span>
          ) : null}
          {r.origin || r.process ? (
            <span
              style={{
                fontSize: 11,
                padding: "4px 10px",
                borderRadius: 999,
                border: `1px solid ${C.hair}`,
                color: C.muted,
                fontWeight: 600,
              }}
            >
              {[r.origin, r.process].filter(Boolean).join(" · ")}
            </span>
          ) : null}
          {r.roastLevel ? (
            <span
              style={{
                fontSize: 11,
                padding: "4px 10px",
                borderRadius: 999,
                background: LV?.c || "#E2E7D4",
                color: LV ? (LV.light ? C.ink : C.cream) : C.oliveDeep,
                fontWeight: 600,
              }}
            >
              {r.roastLevel}
            </span>
          ) : null}
        </div>
        {r.rating ? (
          <div style={{ fontSize: 20, letterSpacing: 3, color: C.rust, marginTop: 10 }}>
            {"★".repeat(r.rating) + "☆".repeat(5 - r.rating)}
          </div>
        ) : null}
        {r.beanDesc ? (
          <div
            style={{
              fontSize: 13,
              color: C.muted,
              lineHeight: 1.5,
              marginTop: 12,
              textAlign: "left",
              paddingLeft: 10,
              borderLeft: `2px solid ${C.hair}`,
            }}
          >
            {r.beanDesc}
          </div>
        ) : null}
      </div>

      {/* curve */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 12 }}>{(r.axis || "watts") + " curve"}</div>
        {hasCurve ? (
          <>
            <div style={{ display: "flex", gap: 6 }}>
              <div style={{ width: 28, position: "relative", flexShrink: 0 }}>
                {yTicks.map((yt, i) => (
                  <div
                    key={i}
                    style={{
                      position: "absolute",
                      right: 0,
                      top: yt.topPct + "%",
                      transform: "translateY(-50%)",
                      fontFamily: MONO,
                      fontSize: 9,
                      color: C.faint,
                    }}
                  >
                    {yt.label}
                  </div>
                ))}
              </div>
              <div
                style={{
                  flex: 1,
                  position: "relative",
                  height: 188,
                  border: `1px solid ${C.hair}`,
                  backgroundColor: C.paperLight,
                  backgroundImage:
                    "repeating-linear-gradient(0deg, rgba(183,175,159,0.55) 0px, rgba(183,175,159,0.55) 0.5px, transparent 0.5px, transparent 15px)," +
                    "repeating-linear-gradient(90deg, rgba(183,175,159,0.55) 0px, rgba(183,175,159,0.55) 0.5px, transparent 0.5px, transparent 15px)",
                }}
              >
                {phaseRects.map((pr, i) => (
                  <div
                    key={i}
                    style={{
                      position: "absolute",
                      top: 0,
                      bottom: 0,
                      left: pr.left + "%",
                      width: pr.w + "%",
                      background: pr.fill,
                    }}
                  />
                ))}
                {/* the reveal lives on a wrapper so the stroke itself is untouched */}
                <div className="cjReveal" style={{ position: "absolute", inset: 0 }}>
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}
                  >
                    {comparePath ? (
                      <path
                        d={comparePath}
                        style={{
                          fill: "none",
                          stroke: C.compare,
                          strokeWidth: 2,
                          strokeDasharray: "5 4",
                          strokeLinejoin: "round",
                          vectorEffect: "non-scaling-stroke",
                        }}
                      />
                    ) : null}
                    <path
                      d={curvePath}
                      style={{
                        fill: "none",
                        stroke: "#C0472B",
                        strokeWidth: 2.5,
                        strokeLinejoin: "round",
                        strokeLinecap: "round",
                        vectorEffect: "non-scaling-stroke",
                      }}
                    />
                  </svg>
                </div>
                {curveDots.map((d, i) => {
                  // each dot lands as the drawing line reaches it
                  const at = (Number(d.x) / 100) * 1100;
                  return (
                    <span key={i}>
                      <span
                        style={{
                          position: "absolute",
                          left: d.x + "%",
                          top: d.y + "%",
                          transform: "translate(-50%,-50%)",
                        }}
                      >
                        <span
                          className="cjDot"
                          style={{
                            display: "block",
                            width: d.mark ? 6 : 10,
                            height: d.mark ? 6 : 10,
                            borderRadius: "50%",
                            background: d.mark ? "#C0472B" : C.paperLight,
                            border: d.mark ? "none" : "2px solid #C0472B",
                            animationDelay: `${at}ms`,
                          }}
                        />
                      </span>
                      <span
                        style={{
                          position: "absolute",
                          left: d.x + "%",
                          top: d.y + "%",
                          transform: `translate(-50%,${d.tagShift})`,
                        }}
                      >
                        <span
                          className="cjIn"
                          style={{
                            display: "block",
                            fontFamily: MONO,
                            fontSize: 8,
                            fontWeight: 700,
                            color: C.rust,
                            animationDelay: `${at + 60}ms`,
                          }}
                        >
                          {d.tag}
                        </span>
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
            <div style={{ position: "relative", height: 14, marginLeft: 34, marginTop: 4 }}>
              {curveDots.map((d, i) =>
                d.tl ? (
                  <div
                    key={i}
                    style={{
                      position: "absolute",
                      left: d.x + "%",
                      transform: "translateX(-50%)",
                      fontFamily: MONO,
                      fontSize: 9,
                      color: C.faint,
                    }}
                  >
                    {d.tl}
                  </div>
                ) : null,
              )}
            </div>
            {dialPath ? (
              <div style={{ marginLeft: 34, marginTop: 8 }}>
                <div
                  style={{
                    position: "relative",
                    height: 28,
                    border: `1px solid ${C.hair}`,
                    borderRadius: 4,
                    backgroundColor: C.paperLight,
                  }}
                >
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}
                  >
                    <path
                      d={dialPath}
                      style={{
                        fill: "none",
                        stroke: C.olive,
                        strokeWidth: 2.5,
                        strokeLinejoin: "round",
                        vectorEffect: "non-scaling-stroke",
                      }}
                    />
                  </svg>
                  <span style={{ position: "absolute", left: 4, top: 2, fontFamily: MONO, fontSize: 8, color: C.faint }}>
                    {dialMax}
                  </span>
                  <span style={{ position: "absolute", left: 4, bottom: 2, fontFamily: MONO, fontSize: 8, color: C.faint }}>
                    1
                  </span>
                </div>
                <div style={{ ...S.mono9, marginTop: 4 }}>heat dial, the shape of it</div>
              </div>
            ) : null}
            {shadeSegs.length > 0 ? (
              <div style={{ marginLeft: 34, marginTop: 8 }}>
                <div style={{ display: "flex", height: 14, borderRadius: 4, overflow: "hidden", border: `1px solid ${C.hair}` }}>
                  {shadeSegs.map((s, i) => (
                    <div key={i} style={{ width: s.w + "%", background: s.c }} />
                  ))}
                </div>
                <div style={{ ...S.mono9, marginTop: 4 }}>bean color, as you saw it</div>
              </div>
            ) : null}
            <div style={{ ...S.mono9, marginTop: 6 }}>{(r.axis || "watts") + " · time →"}</div>
          </>
        ) : (
          <div style={{ fontSize: 13, color: C.muted }}>Not enough milestones logged to draw a curve.</div>
        )}
      </div>

      {/* phase breakdown */}
      {phases.length > 0 ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Phase breakdown</div>
          <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", height: 30 }}>
            {phases.map((p, i) => (
              <div
                key={p.key}
                className="cjSeg"
                style={{
                  animationDelay: `${i * 90}ms`,
                  width: ((p.d / pTotal) * 100).toFixed(1) + "%",
                  background: PHASE[p.key],
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#3A2F1A",
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: MONO,
                }}
              >
                {Math.round((p.d / pTotal) * 100) + "%"}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 2 }}>
            {phases.map((p) => (
              <div
                key={p.key}
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "3px 0", fontSize: 13 }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 2, background: PHASE[p.key] }} />
                  {p.label}
                </span>
                <span style={{ fontFamily: MONO }}>{fmt(p.d)}</span>
              </div>
            ))}
          </div>
          {marks.length ? (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.hair}` }}>
              <div style={{ fontSize: 12, color: C.muted, marginBottom: 7 }}>
                {marks.length} heat {marks.length === 1 ? "mark" : "marks"} through the roast
                {dw ? ", " + marks.filter((m) => m.t >= dw.start && m.t <= dw.end).length + " of them in development" : ""}.
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {marks.map((m, i) => (
                  <span
                    key={i}
                    style={{
                      fontFamily: MONO,
                      fontSize: 10.5,
                      padding: "4px 8px",
                      borderRadius: 999,
                      border: `1px solid ${C.hair}`,
                      background: C.field,
                      color: C.ink,
                      whiteSpace: "nowrap",
                    }}
                  >
                    <span style={{ color: m.dir ? C.rust : C.muted }}>{dirArrow(m.dir) || "·"}</span> {fmtSigned(m.t)}{" "}
                    <span style={{ color: C.muted }}>
                      {[m.dial != null ? "d" + m.dial : null, m.watts + (r.unit || "W")].filter(Boolean).join(" ")}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* compare batches */}
      {sibs.length > 0 ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 4 }}>Compare batches</div>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 10 }}>
            {autoCmp && !st.compareId
              ? "Against the batch right before this one, automatically. Overlay a different one instead."
              : "Overlay another batch of this bean on the curve above."}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
            {sibs.map((s) => {
              const on = effectiveCmpId === s.id;
              const isAuto = on && !st.compareId;
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    if (on) {
                      set({ compareId: null });
                      // Turning off the auto-picked one needs its own flag —
                      // clearing compareId alone would just re-derive the
                      // same pick and look like the tap did nothing.
                      if (isAuto) setAutoCmpOff(true);
                    } else {
                      set({ compareId: s.id });
                      setAutoCmpOff(false);
                    }
                  }}
                  className="pressS"
                  style={{
                    padding: "8px 13px",
                    borderRadius: 999,
                    border: `1px solid ${on ? C.compare : C.hair}`,
                    background: on ? C.compare : C.field,
                    color: on ? C.cream : C.ink,
                    fontFamily: MONO,
                    fontSize: 12,
                    cursor: "pointer",
                    opacity: isAuto ? 0.85 : 1,
                  }}
                >
                  {"B" + (s.batch || 1) + (s.rating ? " " + "★".repeat(s.rating) : "") + (isAuto ? " · last" : "")}
                </button>
              );
            })}
          </div>
          {cmpR ? (
            <div style={{ marginTop: 14 }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 54px 54px",
                  paddingBottom: 6,
                  borderBottom: `1px solid ${C.hair}`,
                  fontSize: 11,
                  color: C.muted,
                }}
              >
                <span>{"Batch " + (r.batch || 1) + " vs batch " + (cmpR.batch || 1)}</span>
                <span style={{ textAlign: "right", color: "#C0472B" }}>this</span>
                <span style={{ textAlign: "right", color: C.compare }}>other</span>
              </div>
              {[
                { k: "Duration", a: fmt(r.durationSec || 0), b: fmt(cmpR.durationSec || 0) },
                { k: "Development", a: devPctOf(r), b: devPctOf(cmpR) },
                { k: "Weight loss", a: lossOf(r), b: lossOf(cmpR) },
                {
                  k: "Dial at charge",
                  a: r.events.charge?.dial != null ? String(r.events.charge.dial) : "—",
                  b: cmpR.events.charge?.dial != null ? String(cmpR.events.charge.dial) : "—",
                },
                {
                  k: "Dial at FC",
                  a: r.events.fc?.dial != null ? String(r.events.fc.dial) : "—",
                  b: cmpR.events.fc?.dial != null ? String(cmpR.events.fc.dial) : "—",
                },
                {
                  k: "Rating",
                  a: r.rating ? r.rating + "★" : "—",
                  b: cmpR.rating ? cmpR.rating + "★" : "—",
                },
              ].map((row) => (
                <div
                  key={row.k}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 54px 54px",
                    padding: "7px 0",
                    borderBottom: "1px solid rgba(183,175,159,0.4)",
                  }}
                >
                  <span style={{ fontSize: 13, color: C.muted }}>{row.k}</span>
                  <span style={{ fontFamily: MONO, fontSize: 12, textAlign: "right", fontWeight: 700 }}>{row.a}</span>
                  <span style={{ fontFamily: MONO, fontSize: 12, textAlign: "right", color: C.compare }}>{row.b}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* flavor wheel */}
      {/* Always shown — an empty wheel is a prompt, not a reason to hide it. */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={S.sectionLabel}>Flavor wheel{bean ? " · bean profile" : ""}</div>
        {hasFlavor ? (
          <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 10 }}>
            <StaticWheel flavors={flavors} />
            <WheelChips flavors={flavors} />
          </div>
        ) : (
          <>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 6, lineHeight: 1.5 }}>
              No tasting notes yet{bean ? ` for ${bean.name}` : ""}. Set them once and every batch of this bean shares
              them.
            </div>
            <button
              onClick={() => set({ screen: "roastEdit", roastDraft: { ...r } })}
              className="pressY"
              style={{
                width: "100%",
                marginTop: 12,
                border: `1px solid ${C.hair}`,
                background: C.field,
                color: C.ink,
                borderRadius: 11,
                padding: 12,
                fontFamily: "inherit",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Add tasting notes
            </button>
          </>
        )}
      </div>

      {/* the machine, set the way this roast had it */}
      {dialAt != null ? (
        <div style={{ ...S.card, marginTop: 12, paddingTop: 4 }}>
          <ClayObject
            build={buildPopper}
            tune={tunePopper}
            v={dialAt / Math.max(1, dialMax)}
            reach={1.5}
            lift={0.74}
            height={190}
            shadow={[1.5, 1.3]}
            inline
            label={`The roaster with its heat dial at ${dialAt}, where this roast ran it`}
          />
          <div style={{ fontFamily: MONO, fontSize: 10.5, color: C.muted, textAlign: "center", marginTop: 2 }}>
            DIAL {dialAt} AT {ev.fc ? "FIRST CRACK" : "CHARGE"}
          </div>
        </div>
      ) : null}

      {/* summary */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 6 }}>Summary</div>
        {sumRows.map((s) => (
          <div
            key={s.k}
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "6px 0",
              borderBottom: "1px solid rgba(183,175,159,0.35)",
            }}
          >
            <span style={{ color: C.muted, fontSize: 13 }}>{s.k}</span>
            <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 13 }}>{s.v}</span>
          </div>
        ))}
      </div>

      {/* tags and notes */}
      {r.tags?.length || r.notes ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 6 }}>Notes</div>
          {r.tags?.length ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: r.notes ? 10 : 0 }}>
              {r.tags.map((t) => (
                <span
                  key={t}
                  style={{
                    fontFamily: MONO,
                    fontSize: 10.5,
                    padding: "4px 9px",
                    borderRadius: 999,
                    background: "#DDE3CC",
                    color: C.oliveDeep,
                    fontWeight: 700,
                  }}
                >
                  {t}
                </span>
              ))}
            </div>
          ) : null}
          {r.notes ? <div style={{ fontSize: 13, lineHeight: 1.5 }}>{r.notes}</div> : null}
        </div>
      ) : null}

      {/* what you saw and heard, as it happened */}
      {shadeObs.length ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 8 }}>What you saw &amp; heard</div>
          {shadeObs.map((o, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "6px 0",
                borderBottom: "1px solid rgba(183,175,159,0.35)",
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                {o.shade != null ? (
                  <span
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: "50%",
                      background: SHADES[o.shade].c,
                      flexShrink: 0,
                      boxShadow: "inset 0 0 0 1px rgba(36,29,22,0.25)",
                    }}
                  />
                ) : (
                  <span style={{ width: 11, flexShrink: 0 }} />
                )}
                <span style={{ fontSize: 13 }}>
                  {[o.shade != null ? SHADES[o.shade].name : null, o.sound].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span style={{ fontFamily: MONO, fontSize: 12, color: C.muted, flexShrink: 0 }}>{fmtSigned(o.t)}</span>
            </div>
          ))}
        </div>
      ) : null}

      {/* milestone log */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 8 }}>Milestone log</div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 52px 40px 56px",
            paddingBottom: 6,
            borderBottom: `1px solid ${C.hair}`,
            fontSize: 11,
            color: C.muted,
          }}
        >
          <span>Event</span>
          <span style={{ textAlign: "right" }}>Time</span>
          <span style={{ textAlign: "right" }}>Dial</span>
          <span style={{ textAlign: "right" }}>{r.unit || "W"}</span>
        </div>
        {KEYS.filter((k) => ev[k])
          .sort((a, b) => ev[a]!.t - ev[b]!.t)
          .map((k) => {
          const m = MS.find((x) => x.key === k)!;
          const e = ev[k]!;
          return (
            <div
              key={k}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 52px 40px 56px",
                padding: "7px 0",
                borderBottom: "1px solid rgba(183,175,159,0.4)",
                alignItems: "baseline",
              }}
            >
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  {e.shade != null ? (
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: "50%",
                        background: SHADES[e.shade].c,
                        flexShrink: 0,
                        boxShadow: "inset 0 0 0 1px rgba(36,29,22,0.25)",
                      }}
                    />
                  ) : null}
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{m.label}</span>
                </span>
                {e.sound ? (
                  <span style={{ display: "block", fontFamily: MONO, fontSize: 10, color: C.muted, marginTop: 2, paddingLeft: 15 }}>
                    {e.sound}
                  </span>
                ) : null}
              </span>
              <span style={{ fontFamily: MONO, fontSize: 12, textAlign: "right" }}>{fmtSigned(e.t)}</span>
              <span style={{ fontFamily: MONO, fontSize: 12, textAlign: "right" }}>{e.dial ? String(e.dial) : "—"}</span>
              <span style={{ fontFamily: MONO, fontSize: 12, textAlign: "right" }}>{e.watts + (r.unit || "W")}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
