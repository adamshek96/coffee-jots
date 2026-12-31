import { useStore } from "../store";
import { beanCard } from "../lib/shelf";
import type { BeanCard } from "../lib/shelf";
import type { Roast } from "../types";

/**
 * What the roaster is set up to do next: a bean, how much of it, and the past
 * roast to follow. Starts out as your last bean and its best batch, so with
 * nothing touched the knob already does the likely thing.
 */
export function useHopper(): {
  cards: BeanCard[];
  card: BeanCard | null;
  follow: Roast | null;
  green: string;
  ready: boolean;
  go: () => void;
} {
  const { st, beginRoast, startRoast } = useStore();
  const cards = st.beans.map((b) => beanCard(b, st.roasts)).sort((a, b) => b.last - a.last);
  const card = cards.find((c) => c.bean.id === st.hopperBean) || cards[0] || null;
  const usable = card?.roasts.filter((r) => r.events?.drop) || [];
  const best = card?.best?.events?.drop ? card.best : null;
  const follow = usable.find((r) => r.id === st.hopperFollow) || best || usable[0] || null;
  const green = st.hopperGreen ?? String(card?.roasts[0]?.greenWeight || st.roasts[0]?.greenWeight || "");
  const ready = !!card && parseFloat(green) > 0;
  const go = () =>
    ready
      ? beginRoast({
          setupMode: "pick",
          setupBeanId: card!.bean.id,
          setupGreen: green,
          setupBatch: null,
          setupLabel: "",
          followId: follow?.id || null,
        })
      : startRoast(card ? { beanId: card.bean.id } : undefined);
  return { cards, card, follow, green, ready, go };
}
