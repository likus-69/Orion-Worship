// The list of saved services ("Sunday 28 Dec", "Youth night", …).
//
// Each service has its own plan, saved in its own file. The first service keeps
// the name `service-plan` that earlier versions used, so nothing has to be moved.

export const DEFAULT_SERVICE_ID = "default";
const MAX_NAME = 60;

export interface ServiceMeta {
  id: string;
  name: string;
  createdAt: string;
}

export interface ServiceIndex {
  /** The service shown in the workspace and on the output. */
  activeId: string;
  services: ServiceMeta[];
}

export const DEFAULT_INDEX: ServiceIndex = {
  activeId: DEFAULT_SERVICE_ID,
  services: [
    { id: DEFAULT_SERVICE_ID, name: "Sunday service", createdAt: "2026-01-01T00:00:00.000Z" },
  ],
};

/** The storage name (file) holding a service's plan. */
export function planStoreName(id: string): string {
  return id === DEFAULT_SERVICE_ID ? "service-plan" : `service-plan-${id}`;
}

/** Tidy a name typed by the operator. Returns null when nothing usable is left. */
export function cleanName(text: string): string | null {
  const name = text.replace(/\s+/g, " ").trim().slice(0, MAX_NAME).trim();
  return name === "" ? null : name;
}

/** Make a name that no other service uses, adding " 2", " 3" … when needed. */
export function uniqueName(name: string, services: readonly ServiceMeta[]): string {
  const taken = new Set(services.map((s) => s.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name} ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/**
 * Make any saved index safe to use: drop broken entries, never be empty, and
 * always point at a service that exists.
 */
export function resolveIndex(raw: ServiceIndex): ServiceIndex {
  const seen = new Set<string>();
  const services = (Array.isArray(raw?.services) ? raw.services : []).filter((s) => {
    const ok =
      s !== null &&
      typeof s === "object" &&
      typeof s.id === "string" &&
      /^[A-Za-z0-9][A-Za-z0-9_-]{0,60}$/.test(s.id) &&
      typeof s.name === "string" &&
      !seen.has(s.id);
    if (ok) seen.add(s.id);
    return ok;
  });
  if (services.length === 0) return DEFAULT_INDEX;
  const activeId = services.some((s) => s.id === raw.activeId) ? raw.activeId : services[0]!.id;
  return { activeId, services };
}

export function activeService(index: ServiceIndex): ServiceMeta {
  const resolved = resolveIndex(index);
  return resolved.services.find((s) => s.id === resolved.activeId)!;
}

export function createServiceMeta(
  name: string,
  existing: readonly ServiceMeta[],
  now: Date = new Date(),
  random: () => number = Math.random,
): ServiceMeta {
  const ids = new Set(existing.map((s) => s.id));
  let id: string;
  do {
    id = `s${now.getTime().toString(36)}${Math.floor(random() * 36 ** 3)
      .toString(36)
      .padStart(3, "0")}`;
    now = new Date(now.getTime() + 1);
  } while (ids.has(id));
  return { id, name, createdAt: now.toISOString() };
}

/** Add a service and make it the active one. */
export function addService(index: ServiceIndex, meta: ServiceMeta): ServiceIndex {
  const current = resolveIndex(index);
  return { activeId: meta.id, services: [...current.services, meta] };
}

export function renameService(index: ServiceIndex, id: string, name: string): ServiceIndex {
  const current = resolveIndex(index);
  return {
    ...current,
    services: current.services.map((s) => (s.id === id ? { ...s, name } : s)),
  };
}

export function setActiveService(index: ServiceIndex, id: string): ServiceIndex {
  const current = resolveIndex(index);
  return current.services.some((s) => s.id === id) ? { ...current, activeId: id } : current;
}

/**
 * Remove a service. The last one can't be removed (returns null). When the
 * active service goes, the one before it (or after, for the first) takes over.
 */
export function removeService(index: ServiceIndex, id: string): ServiceIndex | null {
  const current = resolveIndex(index);
  const at = current.services.findIndex((s) => s.id === id);
  if (at === -1 || current.services.length === 1) return null;
  const services = current.services.filter((s) => s.id !== id);
  if (current.activeId !== id) return { ...current, services };
  return { activeId: (services[at - 1] ?? services[0])!.id, services };
}
