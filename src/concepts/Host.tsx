import { Learn } from "../screens/Learn";
import "./concepts.css";
import { Loop } from "./Loop";
import { Next } from "./Next";
import { put, useTry } from "./state";
import type { Mode, Which } from "./state";
import { Story } from "./Story";

const NAMES: [Which, string][] = [["A", "Next roast"], ["B", "The loop"], ["C", "The story"]];
const MODES: [Mode, string][] = [["today", "You, today"], ["new", "Brand-new person"], ["rest", "Bag resting"], ["brew", "Bag ready"], ["taste", "Just drank it"]];
const ALL = { A: Next, B: Loop, C: Story };

export function Host() {
  const t = useTry();
  const Page = ALL[t.which];
  if (t.book)
    return (
      <>
        <button className="cText" style={{ margin: "-8px 0 4px" }} onClick={() => { put({ book: false }); window.scrollTo(0, 0); }}>← Back to the start</button>
        <Learn />
      </>
    );
  return (
    <div className="cWrap">
      <div className="cTry" aria-label="Try-out controls">
        <div role="radiogroup" aria-label="Direction">
          {NAMES.map(([k, n]) => <button key={k} role="radio" aria-checked={t.which === k} onClick={() => put({ which: k })}>{n}</button>)}
        </div>
        <label>Show it for <select value={t.mode} onChange={(e) => put({ mode: e.target.value as Mode, stars: {} })}>{MODES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      </div>
      <Page key={t.which} />
    </div>
  );
}
