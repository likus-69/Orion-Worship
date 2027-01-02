import * as React from "react";

import { serviceItems, type ServiceItem } from "@/lib/service-data";
import { createOPFSStore, useOPFSStoreValue, type OPFSStore } from "@/lib/opfs-store";
import {
  DEFAULT_INDEX,
  DEFAULT_SERVICE_ID,
  activeService,
  planStoreName,
  resolveIndex,
  type ServiceIndex,
} from "@/lib/services";

// The operator can keep several services ("Sunday 28 Dec", "Youth night" …).
// `service-index` lists them and says which one is active; each service's plan
// is its own store, saved in its own file (see lib/services.ts).
//
// Cross-window sync is handled inside the stores (see opfs-store.ts), so the
// output window always follows the operator's active service.

export const serviceIndexStore = createOPFSStore<ServiceIndex>({
  name: "service-index",
  storageEventKey: "orion-worship:service-index:v1",
  fallback: DEFAULT_INDEX,
});

const planStores = new Map<string, OPFSStore<ServiceItem[]>>();

/** The plan store for one service, created on first use and then shared. */
export function planStoreFor(id: string): OPFSStore<ServiceItem[]> {
  let store = planStores.get(id);
  if (!store) {
    const name = planStoreName(id);
    store = createOPFSStore<ServiceItem[]>({
      name,
      storageEventKey: `orion-worship:${name}:v1`,
      // The first service starts from the example plan; new ones start empty.
      fallback: id === DEFAULT_SERVICE_ID ? serviceItems : [],
    });
    planStores.set(id, store);
  }
  return store;
}

/** Forget a deleted service's store so a later service can't pick up stale data. */
export function dropPlanStore(id: string): void {
  planStores.delete(id);
}

/** The saved services and which one is active. */
export function useServices() {
  const { value, hydrated } = useOPFSStoreValue(serviceIndexStore);
  return React.useMemo(() => {
    const index = resolveIndex(value);
    return { services: index.services, active: activeService(index), hydrated };
  }, [value, hydrated]);
}

/**
 * The active service's plan. Starts from the example plan so first paint
 * matches, then loads the saved one.
 */
export function useServicePlan() {
  const { active, hydrated: indexHydrated } = useServices();
  const store = planStoreFor(active.id);
  const { value: items, hydrated: planHydrated } = useOPFSStoreValue(store);

  const setItems = React.useCallback(
    (updater: ServiceItem[] | ((prev: ServiceItem[]) => ServiceItem[])) => {
      store.set(updater);
    },
    [store],
  );

  const resetPlan = React.useCallback(() => {
    store.set(active.id === DEFAULT_SERVICE_ID ? serviceItems : []);
  }, [store, active.id]);

  return {
    items,
    setItems,
    resetPlan,
    hydrated: indexHydrated && planHydrated,
    service: active,
  };
}
