import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { StaticWheel, WheelChips } from "../components/FlavorWheel";
import { CurveChart, PhaseBreakdown } from "../components/RoastCharts";
import { S, ScreenHeader } from "../components/ui";
import { ClayObject } from "../components/ClayObject";
import { CoffeeBag } from "../components/CoffeeBag";
import { BrewRow, useNow } from "../components/brew";
import { brewsOf, newBrew } from "../lib/brew";
import { bagArtFor } from "../lib/bagArt";
import {
  avg,
  crackDuration,
  curveChartGeom,
  curveFor,
  devPct,
  devWindow,
  fmt,
  fmtSigned,
  heatMarksOf,
  lossPct,
  phaseBreakdown,
  readings,
} from "../lib/calc";
import { buildPopper, tunePopper } from "../lib/models/popper";
import { C, KEYS, LEVELS, MONO, MS, SHADES } from "../lib/constants";
import { daysOff } from "../lib/shelf";
import { useStore } from "../store";

export function RoastDetail() {
  const { st, set, back, startRoast } = useStore();
  const r = st.roasts.find((x) => x.id === st.detailId);
  // Declared before the early return below — a hook can't come after one.
  const [autoCmpOff, setAutoCmpOff] = useState(false);
  const [curveOpen, setCurveOpen] = useState(false);
  const [record, setRecord] = useState(false);
  const now = useNow();
  const profile = st.settings.profile;
  const bagArt = useMemo(
    () => bagArtFor(profile, r || null),
    [profile.bagColor, profile.bagColor2, profile.bagPattern, profile.roastery, profile.displayName, r],
  );
  useEffect(() => {
    // roast vanished (e.g. restore) — bounce to the log
    if (!r) set({ screen: "bags", detailId: null });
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

  // The curve, its milestones, the bean-colour strip, the phase tint and the
  // dial staircase — one geometry object, shared with the finish-roast
  // screen's copy of this same chart so the two can't draw off two
  // different maps of the same roast.
  const chart = curveChartGeom(r, dialMax, cmpR);
  const { phases, total: pTotal } = phaseBreakdown(r);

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
  const brews = brewsOf(st.brews, r.id);
  const cups = brews
    .flatMap((b) => b.tastings || [])
    .sort((a, b) => a.createdAt - b.createdAt);
  const day = daysOff(r, now);
  const shadeObs = (r.observations || []).filter((o) => o.shade != null || o.sound || o.smell);

  return (
    <div>
      <ScreenHeader
        title={"Batch " + (r.batch || 1)}
        onBack={() => back()}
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
      </div>

      {/* one coffee, followed from the green to the cup */}
      <div style={{ marginTop: 22 }}>
        <Stage name="Green" color={SHADES[0].c}>
          <div style={{ fontSize: 14, lineHeight: 1.5 }}>
            {[r.origin, r.process?.toLowerCase(), r.greenWeight ? r.greenWeight + " g" : ""].filter(Boolean).join(", ") ||
              "No origin noted"}
          </div>
          {r.beanDesc ? (
            <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.5, marginTop: 6 }}>{r.beanDesc}</div>
          ) : null}
          {bean ? (
            <button
              onClick={() => set({ screen: "bean", beanDraft: { ...bean, flavors: { ...(bean.flavors || {}) } } })}
              style={linkBtn}
            >
              Bean profile
            </button>
          ) : null}
        </Stage>

        <Stage name="Roast" color={SHADES[2].c}>
          {/* curve */}
          <div style={S.card}>
            <div style={{ ...S.sectionLabel, marginBottom: 12 }}>{(r.axis || "watts") + " curve"}</div>
            <CurveChart geom={chart} axisLabel={r.axis || "watts"} dialMax={dialMax} />
          </div>

          {/* phase breakdown */}
          {phases.length > 0 ? (
            <div style={{ ...S.card, marginTop: 12 }}>
              <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Phase breakdown</div>
              <PhaseBreakdown phases={phases} total={pTotal} marks={marks} dw={dw} unit={r.unit} />
            </div>
          ) : null}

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

          <button onClick={() => setRecord((v) => !v)} aria-expanded={record} style={linkBtn}>
            {record ? "Hide the full record" : "Full roast record"}
          </button>
          {record ? (
            <>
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

              {/* what you saw, heard and smelled, as it happened */}
              {shadeObs.length ? (
                <div style={{ ...S.card, marginTop: 12 }}>
                  <div style={{ ...S.sectionLabel, marginBottom: 8 }}>What you saw, heard &amp; smelled</div>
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
                          {[o.shade != null ? SHADES[o.shade].name : null, o.sound, o.smell].filter(Boolean).join(" · ")}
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
            </>
          ) : null}
        </Stage>

        <Stage name="Rest" color={SHADES[3].c}>
          <div className="restDays" aria-hidden="true">
            {Array.from({ length: 15 }, (_, i) => (
              <i key={i} data-on={i <= day} data-cup={cups.some((t) => t.restDays === i)} />
            ))}
          </div>
          <div style={{ fontSize: 12.5, color: C.muted, marginTop: 7 }}>
            {day === 0 ? "Roasted today" : day > 14 ? `Roasted ${day} days ago` : `Day ${day}`}
            {cups.some((t) => t.restDays != null && t.restDays < 15) ? ". The ringed days are when you tasted it." : ""}
            {r.gone?.how === "gifted" ? `. Given ${r.gone.to ? "to " + r.gone.to : "away"}.` : ""}
          </div>
        </Stage>

        <Stage name="Brew" color={SHADES[4].c} open={!brews.length}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {brews.map((b) => (
              <BrewRow key={b.id} b={b} now={now} onClick={() => set({ screen: "brew", brewId: b.id })} />
            ))}
            <button
              onClick={() => set({ screen: "brewEdit", brewDraft: newBrew(st.roasts, st.brews, r.id), brewId: null })}
              className="pressY"
              style={{ ...S.secondaryBtn, width: "100%", padding: 12, fontSize: 14, background: C.field }}
            >
              {brews.length ? "Brew it again" : "Brew this roast"}
            </button>
          </div>
        </Stage>

        <Stage name="Cup" color={C.rust} open={!cups.length}>
          {cups.map((t) => (
            <div key={t.id} style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 12, color: C.muted, fontFamily: MONO }}>
                {t.rating ? <span style={{ color: C.rust, letterSpacing: 1 }}>{"★".repeat(t.rating)} </span> : null}
                {t.restDays != null ? "day " + t.restDays : new Date(t.createdAt).toLocaleDateString()}
              </div>
              {t.text ? <div style={{ fontSize: 14, lineHeight: 1.5, marginTop: 2 }}>{t.text}</div> : null}
            </div>
          ))}
          {!cups.length ? (
            <div style={{ fontSize: 13, color: C.muted, marginBottom: 10 }}>
              {brews.length ? "Brewed, not tasted yet." : "Brew it and what you taste lands here."}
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
        </Stage>

        <Stage name="Next time" color={C.olive} open>
          <button onClick={() => startRoast({ roast: r })} className="pressY" style={S.primaryBtn}>
            Roast this again
          </button>
          <div style={{ fontSize: 12.5, color: C.muted, marginTop: 8 }}>
            Same bean and weight, pacing against batch {r.batch || 1}.
          </div>
        </Stage>
      </div>
    </div>
  );
}

const linkBtn = {
  border: "none",
  background: "none",
  padding: "11px 0",
  color: C.olive,
  fontFamily: "inherit",
  fontSize: 14,
  fontWeight: 600,
  textDecoration: "underline",
  textUnderlineOffset: 3,
  cursor: "pointer",
} as const;

/** One stop on the thread. Hollow while there's still something to do there. */
function Stage({ name, color, open, children }: { name: string; color: string; open?: boolean; children: ReactNode }) {
  return (
    <section className="stage" data-open={!!open} style={{ "--c": color } as CSSProperties}>
      <h3>{name}</h3>
      {children}
    </section>
  );
}
