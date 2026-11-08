import { ClayObject } from "../components/ClayObject";
import { CurveChart, PhaseBreakdown } from "../components/RoastCharts";
import { buildScale, steamScale, tuneScale } from "../lib/models/scale";
import { S, ScreenHeader } from "../components/ui";
import { avg, curveChartGeom, devPct, devWindow, heatMarksOf, phaseBreakdown } from "../lib/calc";
import { C, EVEN_CAPTIONS, EVEN_DOTS, LEVELS, MONO, ROAST_TAGS } from "../lib/constants";
import { useStore } from "../store";

export function FinishRoast() {
  const { st, set, patchA, savePost } = useStore();
  const a = st.active!;

  const rw = parseFloat(st.postWeight);
  const hasLoss = rw > 0 && a.greenWeight > 0;

  // The same curve the detail screen draws, for the same reason it's there:
  // this is the moment you're about to rate and tag what happened, and the
  // shape of the roast is the thing you're judging it against. Compared
  // against the most recent past roast of this bean automatically — there's
  // no manual picker here the way the detail screen has one, since every
  // other roast in the journal is already "before this one."
  const sibs = st.roasts.filter((x) => x.beanName === a.beanName && x.events && x.events.drop);
  const autoCmp = sibs.sort((x, y) => y.createdAt - x.createdAt)[0] || null;
  const dialMax = a.device.heatMax || 7;
  const chart = curveChartGeom(a, dialMax, autoCmp);
  const { phases, total: pTotal } = phaseBreakdown(a);
  const marks = heatMarksOf(a);
  const dw = devWindow(a);

  /**
   * What this roast's development looks like next to the ones you rated well —
   * read at the moment you're about to rate this one, rather than left for
   * Analytics to tell you after the fact. "Under-developed" and "might be
   * over-developed" are things your own past notes kept guessing at; this is
   * the number behind the guess.
   *
   * Bean-specific when there's enough history to say something precise about
   * this bean in particular; otherwise it falls back to the whole journal, the
   * same way the Analytics insight does.
   */
  const thisDevPct = devPct({ events: a.events });
  const sameBean4 = st.roasts.filter((r) => r.beanName === a.beanName && (r.rating || 0) >= 4);
  const all4 = st.roasts.filter((r) => (r.rating || 0) >= 4);
  const refPool = sameBean4.length >= 2 ? sameBean4 : all4;
  const refDev = avg(refPool.map(devPct).filter((x): x is number => x != null));
  const devCompare =
    thisDevPct != null && refDev != null
      ? { pct: thisDevPct, ref: Math.round(refDev), bean: sameBean4.length >= 2 }
      : null;


  return (
    <div>
      <ScreenHeader title="Finish roast" onBack={() => set({ screen: "live" })} />

      {/* batch number */}
      <div
        style={{
          ...S.card,
          padding: "14px 16px",
          marginBottom: 12,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div>
          <div style={S.sectionLabel}>Batch number</div>
          <div style={{ fontFamily: MONO, fontSize: 20, fontWeight: 700, marginTop: 2 }}>#{a.batch || 1}</div>
        </div>
        <div style={{ display: "flex", gap: 7 }}>
          <button
            onClick={() => patchA({ batch: Math.max(1, (a.batch || 1) - 1) })}
            className="pressS"
            style={{
              width: 44,
              height: 44,
              borderRadius: 11,
              border: `1px solid ${C.hair}`,
              background: C.field,
              fontFamily: MONO,
              fontWeight: 700,
              fontSize: 18,
              cursor: "pointer",
              color: C.ink,
            }}
          >
            −
          </button>
          <button
            onClick={() => patchA({ batch: (a.batch || 1) + 1 })}
            className="pressS"
            style={{
              width: 44,
              height: 44,
              borderRadius: 11,
              border: `1px solid ${C.hair}`,
              background: C.field,
              fontFamily: MONO,
              fontWeight: 700,
              fontSize: 18,
              cursor: "pointer",
              color: C.ink,
            }}
          >
            +
          </button>
        </div>
      </div>

      {/* roasted weight */}
      <div style={S.card}>
        <label style={S.fieldLabel}>Roasted weight (g)</label>
        <ClayObject
          build={() => buildScale("#7A4626", "g", true)}
          animate={steamScale}
          tune={tuneScale}
          v={parseFloat(st.postWeight) || 0}
          reach={0.82}
          lift={0.4}
          height={215}
          spin={-0.42}
          tilt={0.44}
          shadow={[1.3, 1.05]}
          inline
          label={`Scale reading ${st.postWeight || 0} grams of roasted coffee`}
        />
        <input
          value={st.postWeight}
          onChange={(e) => set({ postWeight: e.target.value.replace(/[^0-9.]/g, "") })}
          inputMode="decimal"
          placeholder="74.6"
          style={{ ...S.input, fontFamily: MONO, fontSize: 16 }}
        />
        {hasLoss ? (
          <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 13 }}>
            <span style={{ color: C.muted }}>
              green {a.greenWeight}g → {rw}g
            </span>
            <span style={{ fontWeight: 700, color: C.rust }}>
              −{(a.greenWeight - rw).toFixed(1)}g ({(((a.greenWeight - rw) / a.greenWeight) * 100).toFixed(1)}%)
            </span>
          </div>
        ) : null}
      </div>

      {/* curve — the same chart the detail screen draws, seen before you've
          rated or tagged anything, since it's the thing you're about to
          judge those against */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 4 }}>{(a.axis || "watts") + " curve"}</div>
        <div style={{ fontSize: 12, color: C.muted, marginBottom: 10 }}>
          {autoCmp
            ? `Against batch #${autoCmp.batch || 1}, the last roast of this bean.`
            : "This roast — nothing else of this bean to compare it to yet."}
        </div>
        <CurveChart geom={chart} axisLabel={a.axis || "watts"} dialMax={dialMax} />
      </div>

      {/* phase breakdown */}
      {phases.length > 0 ? (
        <div style={{ ...S.card, marginTop: 12 }}>
          <div style={{ ...S.sectionLabel, marginBottom: 10 }}>Phase breakdown</div>
          <PhaseBreakdown phases={phases} total={pTotal} marks={marks} dw={dw} unit={a.unit} />
        </div>
      ) : null}

      {/* roast level */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 4 }}>Roast level</div>
        <div style={{ fontSize: 12, color: C.muted, marginBottom: 10 }}>Light to dark, left to right.</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
          {LEVELS.map((L) => {
            const on = st.postLevel === L.name;
            return (
              <button
                key={L.name}
                onClick={() => set({ postLevel: on ? "" : L.name })}
                className="pressS"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 7,
                  padding: "7px 13px 7px 9px",
                  borderRadius: 999,
                  border: `1px solid ${on ? L.c : C.hair}`,
                  background: on ? L.c : C.field,
                  color: on ? (L.light ? C.ink : C.cream) : C.ink,
                  fontSize: 13,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <span
                  style={{
                    width: 13,
                    height: 13,
                    borderRadius: "50%",
                    background: L.c,
                    boxShadow: "inset 0 0 0 1px rgba(36,29,22,0.18)",
                  }}
                />
                {L.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* evenness */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 8 }}>Evenness</div>
        <div style={{ display: "flex", gap: 7 }}>
          {[1, 2, 3, 4, 5].map((n) => {
            const on = st.postEven === n;
            return (
              <button
                key={n}
                onClick={() => set({ postEven: n })}
                className="pressS"
                style={{
                  flex: 1,
                  padding: "8px 5px 7px",
                  borderRadius: 11,
                  border: `1.5px solid ${on ? C.olive : C.hair}`,
                  background: on ? "#DDE3CC" : C.field,
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 2, width: "100%" }}>
                  {EVEN_DOTS[n - 1].map((d, i) => (
                    <span
                      key={i}
                      style={{ display: "block", aspectRatio: "1", borderRadius: "50% 50% 45% 55%", background: d }}
                    />
                  ))}
                </span>
                <span style={{ fontFamily: MONO, fontSize: 13, fontWeight: 700, color: on ? C.oliveDeep : C.muted }}>
                  {n}
                </span>
              </button>
            );
          })}
        </div>
        <div style={{ fontSize: 12, color: C.muted, marginTop: 8 }}>{EVEN_CAPTIONS[st.postEven]}</div>
      </div>

      {/* what happened — a tap instead of a sentence */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 10 }}>What happened</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
          {ROAST_TAGS.map((t) => {
            const on = st.postTags.includes(t);
            return (
              <button
                key={t}
                onClick={() =>
                  set({ postTags: on ? st.postTags.filter((x) => x !== t) : [...st.postTags, t] })
                }
                className="pressS"
                style={{
                  padding: "8px 13px",
                  borderRadius: 999,
                  border: `1px solid ${on ? C.olive : C.hair}`,
                  background: on ? C.olive : C.field,
                  color: on ? C.cream : C.ink,
                  fontSize: 13,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      {/* notes */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <label style={S.fieldLabel}>Notes</label>
        <textarea
          value={st.postNotes}
          onChange={(e) => set({ postNotes: e.target.value })}
          rows={3}
          placeholder="Smells great; longer preheat by 30s…"
          style={{ ...S.input, resize: "vertical" }}
        />
      </div>

      {/* how this one developed, next to the ones you rated well — read it
          before you rate this one, not after */}
      {devCompare ? (
        <div style={{ ...S.card, marginTop: 12, display: "flex", gap: 12, alignItems: "center" }}>
          <div
            style={{
              flexShrink: 0,
              width: 54,
              height: 54,
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: MONO,
              fontWeight: 700,
              fontSize: 15,
              color: C.cream,
              background: Math.abs(devCompare.pct - devCompare.ref) <= 3 ? C.olive : C.rust,
            }}
          >
            {devCompare.pct}%
          </div>
          <div style={{ fontSize: 13, lineHeight: 1.45, color: C.ink }}>
            This developed <strong>{devCompare.pct}%</strong> of the roast.{" "}
            {devCompare.bean ? `Your 4★+ roasts of this bean average` : `Your 4★+ roasts average`}{" "}
            <strong>{devCompare.ref}%</strong>.{" "}
            {devCompare.pct < devCompare.ref - 3
              ? "Running shorter than what's worked before."
              : devCompare.pct > devCompare.ref + 3
                ? "Running longer than what's worked before."
                : "Right in that range."}
          </div>
        </div>
      ) : null}

      {/* rating */}
      <div style={{ ...S.card, marginTop: 12 }}>
        <div style={{ ...S.sectionLabel, marginBottom: 8 }}>Roast performance</div>
        <div style={{ display: "flex", gap: 4 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => set({ postRating: st.postRating === n ? 0 : n })}
              className="pressS"
              style={{
                flex: 1,
                height: 52,
                border: "none",
                background: "none",
                cursor: "pointer",
                fontSize: 30,
                lineHeight: 1,
                color: st.postRating >= n ? C.rust : C.hair,
                padding: 0,
                outline: "none",
              }}
            >
              {st.postRating >= n ? "★" : "☆"}
            </button>
          ))}
        </div>
        <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>
          {["Not rated yet", "Poor — learn from it", "Below par", "Solid", "Great roast", "Best of this bean"][st.postRating]}
        </div>
      </div>

      <button onClick={savePost} className="pressY" style={{ ...S.primaryBtn, marginTop: 14 }}>
        Save to journal
      </button>
    </div>
  );
}
