import { describe, expect, it } from "vitest";

import {
  DEFAULT_INDEX,
  DEFAULT_SERVICE_ID,
  activeService,
  addService,
  cleanName,
  createServiceMeta,
  planStoreName,
  removeService,
  renameService,
  resolveIndex,
  setActiveService,
  uniqueName,
  type ServiceIndex,
  type ServiceMeta,
} from "./services";

const meta = (id: string, name = id): ServiceMeta => ({ id, name, createdAt: "2027-01-01" });
const index = (ids: string[], activeId = ids[0]!): ServiceIndex => ({
  activeId,
  services: ids.map((id) => meta(id)),
});

describe("services", () => {
  it("keeps the first service's plan in the file earlier versions used", () => {
    expect(planStoreName(DEFAULT_SERVICE_ID)).toBe("service-plan");
    expect(planStoreName("s1abc")).toBe("service-plan-s1abc");
  });

  it("cleans names", () => {
    expect(cleanName("  Youth   night \n")).toBe("Youth night");
    expect(cleanName("   ")).toBeNull();
    expect(cleanName("x".repeat(100))).toHaveLength(60);
  });

  it("makes names unique without caring about case", () => {
    const services = [meta("a", "Sunday"), meta("b", "sunday 2")];
    expect(uniqueName("Youth", services)).toBe("Youth");
    expect(uniqueName("Sunday", services)).toBe("Sunday 3");
  });

  it("creates ids that are file-safe and unique", () => {
    const first = createServiceMeta("A", [], new Date(0), () => 0.5);
    const second = createServiceMeta("B", [first], new Date(0), () => 0.5);
    expect(first.id).toMatch(/^[a-z0-9]+$/);
    expect(second.id).not.toBe(first.id);
  });

  it("adds a service and makes it active", () => {
    const next = addService(index(["a"]), meta("b"));
    expect(next.activeId).toBe("b");
    expect(next.services.map((s) => s.id)).toEqual(["a", "b"]);
  });

  it("renames and switches", () => {
    expect(renameService(index(["a", "b"]), "b", "New").services[1]!.name).toBe("New");
    expect(setActiveService(index(["a", "b"]), "b").activeId).toBe("b");
    expect(setActiveService(index(["a", "b"]), "zzz").activeId).toBe("a");
  });

  it("removes a service and moves the active one sensibly", () => {
    expect(removeService(index(["a", "b", "c"], "b"), "b")!.activeId).toBe("a");
    expect(removeService(index(["a", "b", "c"], "a"), "a")!.activeId).toBe("b");
    expect(removeService(index(["a", "b", "c"], "a"), "c")!.activeId).toBe("a");
  });

  it("never removes the last service or an unknown one", () => {
    expect(removeService(index(["a"]), "a")).toBeNull();
    expect(removeService(index(["a", "b"]), "zzz")).toBeNull();
  });

  it("repairs damaged saved lists", () => {
    expect(resolveIndex({ activeId: "x", services: [] })).toBe(DEFAULT_INDEX);
    expect(resolveIndex({ activeId: "x", services: null } as never)).toBe(DEFAULT_INDEX);
    const repaired = resolveIndex({
      activeId: "gone",
      services: [meta("a"), meta("a"), { id: "../evil", name: "x" } as never, null as never],
    });
    expect(repaired.services.map((s) => s.id)).toEqual(["a"]);
    expect(repaired.activeId).toBe("a");
    expect(activeService(index(["a", "b"], "b")).id).toBe("b");
  });
});
