// Problems found while loading or saving data, for the app to show the
// operator instead of failing silently.

export type StorageProblemKind =
  /** Saving failed everywhere, so changes exist only on screen. */
  | "save-failed"
  /** A saved file was damaged. It was set aside and defaults were loaded. */
  | "corrupt"
  /** A saved file couldn't be read, so it is left alone rather than overwritten. */
  | "unreadable";

export interface StorageProblem {
  /** `${kind}:${name}`, so the same problem is only listed once. */
  id: string;
  kind: StorageProblemKind;
  /** Storage name, e.g. "user-songs". */
  name: string;
  /** Plain-language name of the data, e.g. "songs". */
  label: string;
  /** For "corrupt": the damaged file's text, so it can be downloaded. */
  rescueText?: string;
  /** For "corrupt": where the damaged copy was kept. */
  savedAs?: string;
  /** For "save-failed": try saving again. */
  retry?: () => void;
}

const LABELS: Record<string, string> = {
  "service-plan": "service plan",
  "user-songs": "songs",
  "user-media": "media",
  "presentation-state": "current slide",
  "service-index": "list of services",
};

function labelFor(name: string): string {
  if (LABELS[name]) return LABELS[name];
  return name.startsWith("service-plan-") ? "service plan" : name;
}

const EMPTY: StorageProblem[] = [];
let problems = new Map<string, StorageProblem>();
let snapshot: StorageProblem[] = EMPTY;
const listeners = new Set<() => void>();

function publish(next: Map<string, StorageProblem>): void {
  problems = next;
  snapshot = next.size === 0 ? EMPTY : [...next.values()];
  for (const listener of listeners) listener();
}

export function reportProblem(problem: Omit<StorageProblem, "id" | "label">): void {
  const id = `${problem.kind}:${problem.name}`;
  const label = labelFor(problem.name);
  publish(new Map(problems).set(id, { ...problem, id, label }));
}

export function clearProblem(id: string): void {
  if (!problems.has(id)) return;
  const next = new Map(problems);
  next.delete(id);
  publish(next);
}

export function clearAllProblems(): void {
  if (problems.size > 0) publish(new Map());
}

export function getProblems(): StorageProblem[] {
  return snapshot;
}

export function subscribeToProblems(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
