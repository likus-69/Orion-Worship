import * as React from "react";

import { serviceItems, type ServiceItem } from "@/lib/service-data";
import { createOPFSStore, useOPFSStoreValue } from "@/lib/opfs-store";

// Persist the service plan to OPFS so songs added during a service survive a
// page refresh. The store starts from the seed plan so SSR and first-paint
// render match, then hydrates from OPFS after mount.
//
// Cross-tab sync is handled inside the store (see opfs-store.ts) — two
// operator windows open on the same origin will see the same plan.

export const servicePlanStore = createOPFSStore<ServiceItem[]>({
  name: "service-plan",
  storageEventKey: "orion-worship:service-plan:v1",
  fallback: serviceItems,
});

/**
 * Persist the service plan to OPFS so songs added during a service survive a
 * page refresh. The hook starts from the seed plan so SSR and first-paint
 * render match, then hydrates from OPFS after mount.
 */
export function useServicePlan() {
  const { value: items, hydrated } = useOPFSStoreValue(servicePlanStore);

  const setItems = React.useCallback(
    (updater: ServiceItem[] | ((prev: ServiceItem[]) => ServiceItem[])) => {
      servicePlanStore.set(updater);
    },
    [],
  );

  const resetPlan = React.useCallback(() => {
    servicePlanStore.set(serviceItems);
  }, []);

  return { items, setItems, resetPlan, hydrated };
}
