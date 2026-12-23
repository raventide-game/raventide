import {
  cloneElement,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode
} from "react";

const VIEWPORT_MARGIN = 8;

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
  children: ReactElement<{ "aria-describedby"?: string }>;
}

export function Tooltip({ content, children }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [shift, setShift] = useState(0);
  const tipRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      setShift(0);
      return;
    }
    const tip = tipRef.current;
    if (!tip) return;
    const rect = tip.getBoundingClientRect();
    setShift(computeTooltipShift(rect.left, rect.right, window.innerWidth));
  }, [open]);

  const show = () => setOpen(true);
  const hide = () => setOpen(false);
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key === "Escape") hide();
  };

  return (
    <span
      className="ui-tooltip-wrap"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={onKeyDown}
    >
      {cloneElement(children, open && content !== null ? { "aria-describedby": id } : {})}
      {open && content !== null && (
        <span
          role="tooltip"
          id={id}
          ref={tipRef}
          className="ui-tooltip"
          style={{ transform: `translateX(calc(-50% + ${shift}px))` }}
        >
          {content}
        </span>
      )}
    </span>
  );
}
