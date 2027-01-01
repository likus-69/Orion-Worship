// What the desktop shell (electron/preload.cjs) offers the app. It is missing
// when the app runs in a plain browser during development.

export type DiskRead =
  { status: "ok"; text: string } | { status: "missing" } | { status: "error"; message: string };

export interface DesktopFiles {
  read(name: string): Promise<DiskRead>;
  write(name: string, text: string): Promise<void>;
  remove(name: string): Promise<void>;
  setAside(name: string, text: string): Promise<{ savedAs: string }>;
}

export type DataResult =
  | { ok: true; path?: string; count?: number; safety?: string | null }
  | { ok: false; canceled?: boolean; error?: string };

export interface DesktopData {
  info(): Promise<{ path: string; backups: string }>;
  openFolder(): Promise<DataResult>;
  backup(): Promise<DataResult>;
  restore(): Promise<DataResult>;
}

export interface OrionDesktop {
  files: DesktopFiles;
  data: DesktopData;
}

declare global {
  interface Window {
    orionDesktop?: OrionDesktop;
  }
}

export function getDesktop(): OrionDesktop | null {
  return typeof window !== "undefined" && window.orionDesktop ? window.orionDesktop : null;
}
