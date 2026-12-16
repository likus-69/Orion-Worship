import * as React from "react";

import { getProblems, subscribeToProblems, type StorageProblem } from "@/lib/storage-status";

const none: StorageProblem[] = [];

/** The storage problems to show the operator right now. */
export function useStorageProblems(): StorageProblem[] {
  return React.useSyncExternalStore(subscribeToProblems, getProblems, () => none);
}
