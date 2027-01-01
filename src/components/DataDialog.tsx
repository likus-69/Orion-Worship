import { useEffect, useState } from "react";
import { FolderOpen, HardDrive, Download, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/ui/dialog";
import { getDesktop, type DataResult } from "@/lib/desktop";

type Props = { open: boolean; onOpenChange: (open: boolean) => void };

export function DataDialog({ open, onOpenChange }: Props) {
  const desktop = getDesktop();
  const [folder, setFolder] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !desktop) return;
    let cancelled = false;
    void desktop.data.info().then((info) => {
      if (!cancelled) setFolder(info.path);
    });
    return () => {
      cancelled = true;
    };
  }, [open, desktop]);

  const run = async (
    action: () => Promise<DataResult>,
    done: (result: Extract<DataResult, { ok: true }>) => string,
  ) => {
    setBusy(true);
    try {
      const result = await action();
      if (result.ok) toast.success(done(result));
      else if (!result.canceled) toast.error(result.error ?? "That did not work.");
    } catch {
      toast.error("That did not work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader className="text-left">
          <div className="flex items-center gap-2">
            <HardDrive className="size-4 text-beam" />
            <DialogTitle className="text-base font-medium">Your data</DialogTitle>
          </div>
          <DialogDescription className="text-[12px]">
            Songs, service plans and media are saved as files on this computer. Make a backup before
            moving to another computer or before big changes.
          </DialogDescription>
        </DialogHeader>

        {desktop ? (
          <div className="space-y-4">
            <div className="rounded border border-hairline bg-panel-raised/50 px-3 py-2">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Saved in
              </div>
              <div className="break-all text-[12.5px]">{folder ?? "…"}</div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => desktop.data.backup(),
                    (r) => `Backup saved${r.path ? `: ${r.path}` : ""}`,
                  )
                }
              >
                <Download className="size-3.5" />
                Back up…
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => desktop.data.restore(),
                    () => "Backup restored",
                  )
                }
              >
                <Upload className="size-3.5" />
                Restore…
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="gap-1.5"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => desktop.data.openFolder(),
                    () => "Opened the data folder",
                  )
                }
              >
                <FolderOpen className="size-3.5" />
                Open folder
              </Button>
            </div>

            <p className="text-[11.5px] text-muted-foreground">
              A safety copy is also made automatically once a day, and before every restore. They
              are kept in the <span className="font-medium">backups</span> folder next to your data.
            </p>
          </div>
        ) : (
          <p className="text-[12.5px] text-muted-foreground">
            Backup and restore are available in the desktop app.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
