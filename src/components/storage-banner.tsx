import { useStorageProblems } from "@/hooks/use-storage-problems";
import { clearProblem, type StorageProblem } from "@/lib/storage-status";

function downloadDamaged(problem: StorageProblem) {
  const blob = new Blob([problem.rescueText ?? ""], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `orion-worship-${problem.name}-damaged.json`;
  link.click();
  URL.revokeObjectURL(url);
}

const buttonClass =
  "rounded border border-current/40 px-2 py-0.5 text-[11px] font-medium hover:bg-foreground/10";

function Corrupt({ problem }: { problem: StorageProblem }) {
  return (
    <>
      <strong>Saved data for {problem.label} was damaged.</strong> The app started from the default,
      and the damaged copy was kept.
      <button className={buttonClass} onClick={() => downloadDamaged(problem)}>
        Download damaged file
      </button>
      <button className={buttonClass} onClick={() => clearProblem(problem.id)}>
        Dismiss
      </button>
    </>
  );
}

function SaveFailed({ problems }: { problems: StorageProblem[] }) {
  return (
    <>
      <strong>Couldn&apos;t save {list(problems)}.</strong> Changes are on screen but will be lost
      if you close this tab. Check the device has free space.
      <button className={buttonClass} onClick={() => problems.forEach((p) => p.retry?.())}>
        Try again
      </button>
    </>
  );
}

function Unreadable({ problems }: { problems: StorageProblem[] }) {
  return (
    <>
      <strong>Couldn&apos;t read the saved data for {list(problems)}.</strong> To avoid overwriting
      it, changes won&apos;t be saved until you reload.
      <button className={buttonClass} onClick={() => window.location.reload()}>
        Reload
      </button>
    </>
  );
}

const list = (problems: StorageProblem[]) => problems.map((p) => p.label).join(", ");

/** Warns the operator when data couldn't be saved or read. Shown in the workspace, never on the projector. */
export function StorageBanner() {
  const problems = useStorageProblems();
  if (problems.length === 0) return null;
  const ofKind = (kind: StorageProblem["kind"]) => problems.filter((p) => p.kind === kind);
  const saveFailed = ofKind("save-failed");
  const unreadable = ofKind("unreadable");
  const row = "flex flex-wrap items-center gap-x-3 gap-y-1 py-0.5";
  return (
    <div
      role="alert"
      className="shrink-0 border-b border-destructive/50 bg-destructive/20 px-4 py-2 text-xs text-foreground"
    >
      {unreadable.length > 0 && (
        <div className={row}>
          <Unreadable problems={unreadable} />
        </div>
      )}
      {saveFailed.length > 0 && (
        <div className={row}>
          <SaveFailed problems={saveFailed} />
        </div>
      )}
      {ofKind("corrupt").map((problem) => (
        <div key={problem.id} className={row}>
          <Corrupt problem={problem} />
        </div>
      ))}
    </div>
  );
}
