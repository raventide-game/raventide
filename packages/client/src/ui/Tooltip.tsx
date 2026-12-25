import {
  cloneElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode
} from "react";
import { createPortal } from "react-dom";

const VIEWPORT_MARGIN = 8;
const ANCHOR_GAP = 8;

export function computeTooltipShift(
  left: number,
  right: number,
  viewportWidth: number,
  margin: number = VIEWPORT_MARGIN
): number {
  if (left < margin) return margin - left;
  if (right > viewportWidth - margin) return viewportWidth - margin - right;
  return 0;
}

interface TooltipProps {
  content: ReactNode;
  children: ReactElement<{ "aria-describedby"?: string; "aria-expanded"?: boolean }>;
  description?: string;
}

export function Tooltip({ content, children, description }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const touchRef = useRef(false);
  const openAtPressRef = useRef<boolean | null>(null);
  const toggletip = description !== undefined;

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const anchor = wrapRef.current?.getBoundingClientRect();
    const tip = tipRef.current?.getBoundingClientRect();
    if (!anchor || !tip) return;
    const centre = anchor.left + anchor.width / 2;
    const shift = computeTooltipShift(centre - tip.width / 2, centre + tip.width / 2, window.innerWidth);
    const below = anchor.bottom + ANCHOR_GAP;
    const fitsBelow = below + tip.height <= window.innerHeight - VIEWPORT_MARGIN;
    const top = fitsBelow ? below : Math.max(VIEWPORT_MARGIN, anchor.top - ANCHOR_GAP - tip.height);
    setPosition({ left: centre - tip.width / 2 + shift, top });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && wrapRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onEscape);
    };
  }, [open]);

  const show = () => setOpen(true);
  const hide = () => setOpen(false);
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    openAtPressRef.current = null;
    if (toggletip && (event.key === "Enter" || event.key === " ")) event.stopPropagation();
  };

  return (
    <span
      ref={wrapRef}
      className="ui-tooltip-wrap"
      onPointerEnter={(event) => {
        touchRef.current = event.pointerType === "touch";
        if (!touchRef.current) show();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch") hide();
      }}
      onPointerDown={(event) => {
        touchRef.current = event.pointerType === "touch";
        openAtPressRef.current = open;
        if (touchRef.current && !toggletip) setOpen((prev) => !prev);
      }}
      onClick={() => {
        if (!toggletip) return;
        setOpen(!(openAtPressRef.current ?? open));
        openAtPressRef.current = null;
      }}
      onFocus={() => {
        if (!touchRef.current) show();
      }}
      onBlur={hide}
      onKeyDown={onKeyDown}
    >
      {cloneElement(children, {
        ...(open && content !== null ? { "aria-describedby": id } : toggletip ? { "aria-describedby": `${id}-text` } : {}),
        ...(toggletip ? { "aria-expanded": open } : {})
      })}
      {toggletip && (
        <span id={`${id}-text`} className="visually-hidden">
          {description}
        </span>
      )}
      {open &&
        content !== null &&
        createPortal(
          <span
            role="tooltip"
            id={id}
            ref={tipRef}
            className="ui-tooltip"
            style={position ? { left: position.left, top: position.top } : { left: 0, top: 0, visibility: "hidden" }}
          >
            {content}
          </span>,
          document.body
        )}
    </span>
  );
}
