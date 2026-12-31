import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { nextPage, pageAt, PAGES } from "../../lib/book";
import type { PageName } from "../../lib/book";
import { haptic } from "../../lib/haptics";
import { useStore } from "../../store";
import { BeanTable } from "./BeanTable";
import "./book.css";
import { Curves } from "./Curves";
import { Now } from "./Now";
import { Phases } from "./Phases";
import { Places } from "./Places";
import { Progress } from "./Progress";
import { Scores } from "./Scores";
import { Tray } from "./Tray";

const BODY: Record<PageName, (p: { on: boolean }) => JSX.Element> = {
  Now,
  Curves,
  Progress,
  Places,
  Phases,
  Scores,
  Beans: BeanTable,
  Tray,
};

/** How far a page has to be pulled, as a share of its width, before it turns. */
const PULL = 0.16;

/** Insights as a passport: each page is one part of the journal, and you flip through them. */
export function Book() {
  const { st, set } = useStore();
  const at = pageAt(st.page);
  const [drag, setDrag] = useState(0);
  const from = useRef<{ x: number; y: number; w: number; on: boolean } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(560);

  // The book is as tall as the page it's open at.
  useLayoutEffect(() => {
    const el = live.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight + 5));
    ro.observe(el);
    return () => ro.disconnect();
  }, [at]);

  // A new page starts at its top, wherever you'd read down to on the last one.
  const was = useRef(at);
  useEffect(() => {
    const tab = tabs.current?.children[at] as HTMLElement | undefined;
    if (tab && tabs.current) tabs.current.scrollTo({ left: tab.offsetLeft - (tabs.current.clientWidth - tab.offsetWidth) / 2, behavior: was.current === at ? "auto" : "smooth" });
    if (was.current === at) return;
    was.current = at;
    haptic("detent");
    const y = top.current!.getBoundingClientRect().top + window.scrollY - 8;
    if (window.scrollY > y) window.scrollTo({ top: y });
  }, [at]);

  const go = (k: number) => PAGES[k] && set({ page: PAGES[k].name });
  const end = () => {
    if (from.current?.on && Math.abs(drag) > PULL) go(at + (drag < 0 ? 1 : -1));
    from.current = null;
    setDrag(0);
  };

  return (
    <div ref={top}>
      <div className="bkTabs noScrollbar" ref={tabs} role="tablist" aria-label="Pages">
        {PAGES.map((p, k) => (
          <button key={p.name} role="tab" aria-selected={k === at} onClick={() => go(k)} style={{ "--c": p.c } as CSSProperties}>
            {p.name}
          </button>
        ))}
      </div>
      <div
        className="book"
        style={{ height: h }}
        onPointerDown={(e) => {
          // Charts, chip rows and the bag have a drag of their own.
          if ((e.target as Element).closest("canvas, [data-own], .bkRow")) return;
          from.current = { x: e.clientX, y: e.clientY, w: e.currentTarget.clientWidth, on: false };
        }}
        onPointerMove={(e) => {
          const f = from.current;
          if (!f) return;
          const dx = e.clientX - f.x;
          if (!f.on && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(e.clientY - f.y)) f.on = true;
          if (f.on) setDrag(dx / f.w);
        }}
        onPointerUp={end}
        onPointerLeave={end}
        onPointerCancel={() => {
          from.current = null;
          setDrag(0);
        }}
        onClickCapture={(e) => {
          // Letting go of a page over a button isn't pressing it.
          if (Math.abs(drag) > 0.03) e.stopPropagation();
        }}
      >
        {PAGES.map((p, k) => {
          const pull = k === at && drag < 0 && at < PAGES.length - 1 ? drag : k === at - 1 && drag > 0 ? drag - 1 : null;
          const Body = BODY[p.name];
          const near = Math.abs(k - at) <= 1;
          return (
            <div
              key={p.name}
              className="leaf"
              role="tabpanel"
              aria-label={p.name}
              data-live={k === at ? "" : undefined}
              // React 18 has no `inert` prop, only the attribute.
              {...{ inert: k === at ? undefined : "" }}
              style={{
                zIndex: PAGES.length - k,
                transform: `rotateY(${pull != null ? pull * 150 : k < at ? -150 : 0}deg)`,
                visibility: near ? "visible" : "hidden",
                transition: pull != null ? "none" : "transform 540ms cubic-bezier(.4,.1,.2,1), visibility 540ms",
              }}
            >
              {near ? (
                <div ref={k === at ? live : undefined}>
                  <Body on={k === at} />
                  <div className="leafEnd">
                    <span>
                      {k + 1} / {PAGES.length}
                    </span>
                    <button onClick={() => set({ page: nextPage(p.name) })}>{k < PAGES.length - 1 ? `${PAGES[k + 1].name} →` : "Back to the front"}</button>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
