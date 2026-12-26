import { useState, type ReactNode } from "react";

const PREFIX = "raventide.panel.";

export function useSessionFlag(id: string, initial: boolean): [boolean, (next: boolean) => void] {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.sessionStorage.getItem(PREFIX + id);
      return stored === null ? initial : stored === "1";
    } catch {
      return initial;
    }
  });
  const set = (next: boolean) => {
    setValue(next);
    try {
      window.sessionStorage.setItem(PREFIX + id, next ? "1" : "0");
    } catch {
      return;
    }
  };
  return [value, set];
}

interface PanelSectionProps {
  readonly id: string;
  readonly title: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly children: ReactNode;
}

export function PanelSection({ id, title, open, onOpenChange, children }: PanelSectionProps) {
  return (
    <details
      className="panel-section"
      data-testid={`panel-section-${id}`}
      open={open}
      onToggle={(e) => {
        if (e.currentTarget.open !== open) onOpenChange(e.currentTarget.open);
      }}
    >
      <summary className="hud-section-label">{title}</summary>
      <div className="panel-section-body">{children}</div>
    </details>
  );
}

export function SessionSection({
  id,
  title,
  defaultOpen,
  children
}: {
  readonly id: string;
  readonly title: string;
  readonly defaultOpen: boolean;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useSessionFlag(id, defaultOpen);
  return (
    <PanelSection id={id} title={title} open={open} onOpenChange={setOpen}>
      {children}
    </PanelSection>
  );
}
