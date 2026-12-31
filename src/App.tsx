import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SCREENS } from "./screens";
import { LockScreen } from "./components/LockScreen";
import { Toast } from "./components/ui";
import { PlaceDial } from "./components/PlaceDial";
import { JotsMark } from "./components/JotsMark";
import { C } from "./lib/constants";
import { PLACES, isPlace, placeOf } from "./lib/nav";
import { useStore } from "./store";
import type { Screen } from "./store";

function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 900px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

export function App() {
  const { st } = useStore();
  const wide = useWide();

  const beside = (s: Screen) => wide && (s === "bags" || s === "detail");
  /** Which way the dial last turned, so a place slides in from that side. */
  const was = useRef({ screen: st.screen, beside: false });
  const order = PLACES.findIndex((p) => p.screen === st.screen);
  const wasOrder = PLACES.findIndex((p) => p.screen === was.current.screen);
  const slide =
    was.current.screen !== st.screen && order >= 0 && wasOrder >= 0
      ? order > wasOrder
        ? "fromRight"
        : "fromLeft"
      : "";
  const [slid, setSlid] = useState("");
  // Every screen opens at its top; Back puts one where you left it.
  useLayoutEffect(() => {
    const both = was.current.beside && beside(st.screen);
    was.current = { screen: st.screen, beside: beside(st.screen) };
    setSlid(slide);
    // The log stays put while you read down it and open roasts next to it.
    if (!both) window.scrollTo(0, st.openAt);
  }, [st.screen, st.detailId, st.locked, st.loaded]);

  if (!st.loaded)
    return (
      <div
        className="appShell"
        style={{
          background: C.olive,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <div
            style={{
              animation: "cjWobble 800ms ease-in-out",
              display: "inline-block",
            }}
          >
            <JotsMark size={80} tile color={C.cream} ground={C.olive} />
          </div>
        </div>
      </div>
    );
  if (st.locked)
    return (
      <>
        <LockScreen />
        <Toast msg={st.toast} />
      </>
    );

  let screen: Screen = st.screen;
  if ((screen === "live" || screen === "post") && !st.active) screen = "home";

  if (screen === "brewEdit" && !st.brewDraft) screen = "brews";

  const Cmp = SCREENS[screen] || SCREENS.home;
  const Bags = SCREENS.bags;
  const Detail = SCREENS.detail;

  // iPad: the log and a roast breathe side by side; everything else stays phone-sized.
  const sideBySide = beside(screen) && Bags && Detail;
  const dial = placeOf(screen) ? " withDial" : "";

  return (
    <>
      <div className="appShell">
        {sideBySide ? (
          <div className={"twoCol" + dial}>
            <div>
              <Bags />
            </div>
            <div>
              {st.detailId ? (
                <Detail />
              ) : (
                <div
                  style={{
                    border: `1px dashed ${C.hair}`,
                    borderRadius: 16,
                    padding: 32,
                    textAlign: "center",
                    color: C.muted,
                    fontSize: 13,
                    marginTop: 70,
                  }}
                >
                  Pick a roast from the log to read it here.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className={"appCol" + dial}>
            <div key={isPlace(screen) ? screen : "page"} className={isPlace(screen) ? slid : undefined}>
              {Cmp ? <Cmp /> : null}
            </div>
          </div>
        )}
      </div>
      {dial ? <PlaceDial /> : null}
      <Toast msg={st.toast} over={screen === "live" ? 212 : dial ? 92 : undefined} />
    </>
  );
}
