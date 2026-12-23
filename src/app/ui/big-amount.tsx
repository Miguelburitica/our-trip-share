import { Fragment } from "react";

/**
 * Rough width in em of a bold amount ("$1.687.000"): digits and letters ~0.62, separators ~0.32.
 * A little generous on purpose, so the text never touches the edge.
 */
const widthEm = (text: string) => [...text].reduce((w, ch) => w + (/[.,\s]/.test(ch) ? 0.32 : 0.62), 0);

/** Font size for a hero amount: `rem` when it fits, else as big as its container (`@container`) allows. */
export const fitFont = (text: string, rem: number) => ({ fontSize: `min(${rem}rem, calc(100cqi / ${Math.max(1, widthEm(text)).toFixed(2)}))` });

/**
 * The big number of a card or screen. It shrinks to its card on narrow screens, zoomed pages or long
 * amounts, and as a last resort (text enlarged by the system) it wraps at a
 * thousands mark, never inside a group of digits (that would read as another amount).
 */
export function BigAmount({ children, rem = 3, className = "" }: { children: string; rem?: number; className?: string }) {
  return (
    <span className="@container block w-full min-w-0">
      <span className={`tabular block leading-tight font-bold tracking-tight ${className}`} style={fitFont(children, rem)}>
        {children.split(/(?<=[.,])/).map((part, n) => (
          <Fragment key={n}>
            {n > 0 && <wbr />}
            {part}
          </Fragment>
        ))}
      </span>
    </span>
  );
}
