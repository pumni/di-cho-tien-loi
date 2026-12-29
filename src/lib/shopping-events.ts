export interface ShoppingEvent {
  type: "lists_changed" | "list_updated";
  householdId: string;
  listId?: string;
  at: string;
}

type ShoppingListener = (event: ShoppingEvent) => void;

const globalBus = globalThis as unknown as {
  __shoppingEventBus?: Map<string, Set<ShoppingListener>>;
};

function getBus(): Map<string, Set<ShoppingListener>> {
  if (!globalBus.__shoppingEventBus) {
    globalBus.__shoppingEventBus = new Map();
  }
  return globalBus.__shoppingEventBus;
}

export function subscribeShoppingEvents(
  householdId: string,
  listener: ShoppingListener
): () => void {
  const bus = getBus();
  let set = bus.get(householdId);
  if (!set) {
    set = new Set();
    bus.set(householdId, set);
  }
  set.add(listener);

  return () => {
    const current = bus.get(householdId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      bus.delete(householdId);
    }
  };
}

export function emitShoppingEvent(
  householdId: string,
  type: ShoppingEvent["type"],
  listId?: string
): void {
  const listeners = getBus().get(householdId);
  if (!listeners || listeners.size === 0) return;

  const event: ShoppingEvent = {
    type,
    householdId,
    ...(listId ? { listId } : {}),
    at: new Date().toISOString(),
  };

  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Ignore listener errors to avoid breaking other subscribers
    }
  }
}
