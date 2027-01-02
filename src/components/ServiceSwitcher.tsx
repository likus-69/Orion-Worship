import { useState } from "react";
import { CalendarDays, ChevronDown, Copy, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";
import { uniqueName, type ServiceMeta } from "@/lib/services";

type NameMode = "new" | "copy" | "rename";

type Props = {
  services: ServiceMeta[];
  active: ServiceMeta;
  onSwitch: (id: string) => void;
  /** `copyCurrent` starts the new service from this one's plan. */
  onCreate: (name: string, copyCurrent: boolean) => void;
  onRename: (name: string) => void;
  onDelete: () => void;
};

const COPY: Record<NameMode, { title: string; description: string; button: string }> = {
  new: {
    title: "New service",
    description: "Starts empty. Add songs and items from the library.",
    button: "Create",
  },
  copy: {
    title: "Copy this service",
    description:
      "Starts with everything in the current service. Changes don't affect the original.",
    button: "Create copy",
  },
  rename: { title: "Rename service", description: "Choose a new name.", button: "Rename" },
};

/** Pick, create, copy, rename or delete a service. */
export function ServiceSwitcher({
  services,
  active,
  onSwitch,
  onCreate,
  onRename,
  onDelete,
}: Props) {
  const [mode, setMode] = useState<NameMode | null>(null);
  const [name, setName] = useState("");

  const openDialog = (next: NameMode) => {
    setName(
      next === "rename"
        ? active.name
        : next === "copy"
          ? uniqueName(`Copy of ${active.name}`, services)
          : "",
    );
    setMode(next);
  };

  const submit = () => {
    if (!mode || name.trim() === "") return;
    if (mode === "rename") onRename(name);
    else onCreate(name, mode === "copy");
    setMode(null);
  };

  return (
    <div className="px-1.5 pb-1">
      {/* modal={false}: the name dialog opens from a menu item without fighting it for focus. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            title="Switch service"
            className="flex w-full items-center gap-2 rounded bg-panel-raised px-2 py-1.5 text-left text-[12px] ring-1 ring-inset ring-hairline transition-colors hover:bg-panel-raised/70"
          >
            <CalendarDays className="size-3.5 shrink-0 text-beam" />
            <span className="min-w-0 flex-1 truncate font-medium">{active.name}</span>
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuRadioGroup value={active.id} onValueChange={onSwitch}>
            {services.map((service) => (
              <DropdownMenuRadioItem key={service.id} value={service.id} className="text-[12px]">
                <span className="truncate">{service.name}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="gap-2 text-[12px]" onSelect={() => openDialog("new")}>
            <Plus className="size-3.5" /> New service…
          </DropdownMenuItem>
          <DropdownMenuItem className="gap-2 text-[12px]" onSelect={() => openDialog("copy")}>
            <Copy className="size-3.5" /> Copy this service…
          </DropdownMenuItem>
          <DropdownMenuItem className="gap-2 text-[12px]" onSelect={() => openDialog("rename")}>
            <Pencil className="size-3.5" /> Rename…
          </DropdownMenuItem>
          <DropdownMenuItem
            className="gap-2 text-[12px] text-destructive focus:text-destructive"
            disabled={services.length < 2}
            onSelect={onDelete}
          >
            <Trash2 className="size-3.5" /> Delete this service…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={mode !== null} onOpenChange={(open) => !open && setMode(null)}>
        <DialogContent className="max-w-sm">
          {mode && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
              className="space-y-4"
            >
              <DialogHeader className="text-left">
                <DialogTitle className="text-base font-medium">{COPY[mode].title}</DialogTitle>
                <DialogDescription className="text-[12px]">
                  {COPY[mode].description}
                </DialogDescription>
              </DialogHeader>
              <input
                id="service-name"
                autoFocus
                value={name}
                maxLength={60}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Sunday 4 Jan"
                aria-label="Service name"
                className="h-9 w-full rounded-md border border-hairline bg-background px-3 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-beam/50"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setMode(null)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={name.trim() === ""}>
                  {COPY[mode].button}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
