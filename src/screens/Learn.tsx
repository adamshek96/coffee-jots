import { useNow } from "../components/brew";
import { Book } from "../components/book/Book";
import { JotsMark } from "../components/JotsMark";
import { NextUp } from "../components/NextUp";
import { Avatar } from "../components/PlaceHead";
import { S } from "../components/ui";
import { C } from "../lib/constants";
import { waiting } from "../lib/nav";
import { useStore } from "../store";

const WEEK = 7 * 24 * 3600 * 1000;

/** The front page: your roasting, as a passport you flip through. */
export function Learn() {
  const store = useStore();
  const { st } = store;
  const now = useNow();
  const next = waiting(st.roasts, st.brews, now)[0];

  // weekly backup nudge: roasted in the last week, but no export for 7+ days
  const last = st.roasts[0];
  const needsBackup =
    !!last &&
    now - (last.finishedAt || last.createdAt) < WEEK &&
    (st.settings.lastExportAt == null || now - st.settings.lastExportAt > WEEK);

  return (
    <div>
      <div style={{ marginBottom: 10, display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <JotsMark size={34} tile drop />
            {/* The product is always Jots at the top; a roastery name is a
                subtitle, never a replacement for the name. */}
            <h1 style={{ margin: 0, fontSize: 32, lineHeight: 1.1, fontWeight: 700, letterSpacing: "-0.03em" }}>Jots</h1>
          </div>
          {st.settings.profile.roastery ? <div style={{ fontSize: 13.5, color: C.muted, marginTop: 5 }}>{st.settings.profile.roastery}</div> : null}
        </div>
        <Avatar />
      </div>

      <Book />

      {next ? (
        <div style={{ marginTop: 18 }}>
          <NextUp w={next} />
        </div>
      ) : null}

      {needsBackup ? (
        <div
          style={{
            ...S.card,
            border: `1.5px solid ${C.rust}`,
            padding: "12px 14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Back up this week's roasts?</div>
            <div style={{ fontSize: 12.5, color: C.muted, marginTop: 2 }}>You haven't exported in over a week.</div>
          </div>
          <button
            onClick={store.exportJournal}
            className="pressY"
            style={{
              flexShrink: 0,
              border: "none",
              background: C.rust,
              color: C.cream,
              borderRadius: 11,
              padding: "12px 13px",
              fontFamily: "inherit",
              fontSize: 13.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Export now
          </button>
        </div>
      ) : null}
    </div>
  );
}
