import { useState } from "react";
import { MiniBag } from "../components/MiniBag";
import { PlaceIcon } from "../components/PlaceIcon";
import { callName, many, tag } from "../lib/progress";
import { counter } from "../lib/shelf";
import { useStore } from "../store";
import { Big, named, openBook, Stars, Top } from "./parts";
import { useCta, useMoment } from "./useMoment";

const STEPS = ["Roast", "Rest", "Brew", "Rate"] as const;
const AT = { new: 0, roast: 0, live: 0, rest: 1, brew: 2, taste: 3 } as const;
const R = 116;
const arc = (a: number, b: number) => {
  const p = (d: number) => [160 + R * Math.sin((d * Math.PI) / 180), 150 - R * Math.cos((d * Math.PI) / 180)];
  const [x, y] = p(a);
  const [u, v] = p(b);
  return `M${x} ${y}A${R} ${R} 0 0 1 ${u} ${v}`;
};

/** B. The moment leads: one bag going round, and the step it's on. */
export function Loop() {
  const m = useMoment();
  const { st, set } = useStore();
  const [peek, setPeek] = useState<number | null>(null);
  const at = AT[m.kind];
  const r = m.about;
  const p = m.plan;
  const say: Record<typeof m.kind, [string, string, string, () => void]> = {
    new: ["Roast, rest, brew, rate. Then do it better.", "Every bag goes round once, and teaches you one thing for the next. Start with a roast.", "Log your first roast", m.roast],
    live: ["Your roast is going.", "It's waiting for your next tap.", "Back to your roast", m.roast],
    roast: [p ? `Time for ${p.next}.` : "Time to roast.", p ? `${callName(p.last)}. ${p.doThis}` : "", p ? `Roast ${p.next}` : "Roast", m.roast],
    rest: [r ? `${tag(r)} is resting.` : "", r ? `${callName(r)}. Leave it ${many(m.wait, "more day")}. It tastes sharp if you open it now, so this is a good time to roast another.` : "", p ? `Roast ${p.next} meanwhile` : "Roast", m.roast],
    brew: [r ? `${tag(r)} is ready. Brew it.` : "", r ? `${callName(r)}, rested ${many(m.day, "day")}. Find out if that roast worked.` : "", r ? `Brew ${tag(r)}` : "Brew", () => r && m.brew(r)],
    taste: [r ? `How was ${tag(r)}?` : "", r ? `${callName(r)}. Your answer sets up your next roast.` : "", "", () => document.querySelector<HTMLElement>(".cStars button")?.focus()],
  };
  const [h, sub, cta, go] = say[m.kind];
  useCta(["Roast", "Roast", "Brew", "Rate"][at] && m.kind === "live" ? "Resume" : ["Roast", "Roast", "Brew", "Rate"][at], go);

  const bags = counter(st.roasts, st.brews, Date.now());
  const fresh = m.kind === "new";
  const inside: [string, string, () => void][] = fresh
    ? [["Log the heat and four moments as they happen.", "Roast", () => set({ screen: "home" })], ["Coffee needs a few days before it tastes right. Jots counts them.", "Bags", () => set({ screen: "bags" })], ["Brew it or give it away.", "Brew", () => set({ screen: "brews" })], ["Say how good it was. That picks your next change.", "Insights", openBook]]
    : [[p ? `Next up is ${p.next}: ${p.short}.` : "Nothing set up yet.", "Roast", () => set({ screen: "home" })], [bags.some((b) => b.state === "resting") ? `${many(bags.filter((b) => b.state === "resting").length, "bag")} still resting.` : "No bags resting.", "Bags", () => set({ screen: "bags" })], [`${many(bags.filter((b) => b.state === "ready").length, "bag")} ready to brew or give away.`, "Brew", () => set({ screen: "brews" })], [`${m.roasts.filter((x) => (x.rating || 0) >= 4).length} of ${m.roasts.length} reached 4★.`, "Passport", openBook]];
  const gap = 23;
  return (
    <>
      <Top />
      <h1 className="cH">{h}</h1>
      <p className="cP">{sub}</p>
      <div className="cRing">
        <svg viewBox="0 0 320 300" aria-hidden="true">
          {STEPS.map((_, k) => (
            <path key={k} d={arc(k * 90 + gap, k * 90 + 90 - gap)} fill="none" stroke={k < at ? "#B4532A" : "#b7af9f"} strokeWidth="5" strokeLinecap="round" strokeDasharray={k < at ? undefined : "1 11"} />
          ))}
        </svg>
        <div className="mid">{r ? <MiniBag r={r} w={78} /> : <b>You</b>}</div>
        {STEPS.map((s, k) => (
          <button key={s} className={"st s" + k} data-at={k === at} data-done={k < at} aria-pressed={peek === k} onClick={() => setPeek(peek === k ? null : k)}>
            <i>{k === 3 ? <span style={{ fontSize: 23, lineHeight: 1 }}>★</span> : <PlaceIcon place={(["home", "bags", "brews"] as const)[k]} on={k === at} />}</i>
            {s}
          </button>
        ))}
      </div>
      {peek != null ? (
        <button className="cSide" onClick={inside[peek][2]}>{inside[peek][0]}<b>{inside[peek][1]}</b></button>
      ) : null}
      {m.kind === "taste" && r ? <Stars r={r} /> : <Big go={go}>{cta}</Big>}
      {!fresh ? (
        <button className="cText" onClick={openBook}>{m.roasts.length} times round so far. Open your passport</button>
      ) : null}
      {r && m.kind === "brew" ? <button className="cText" onClick={() => set({ screen: "bags", bagId: r.id })}>Giving {named(r)} away? Mark it gifted</button> : null}
    </>
  );
}
