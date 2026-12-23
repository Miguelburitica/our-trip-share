/** Tonal form primitives (docs/DESIGN.md), shared by the screens; `desk`, `cols`, `col` lay out trip screens on the Mac. */
export const ui = {
  /** A trip screen's `<main>` on the Mac: up to 1120px of content, centered beside the side menu. */
  desk: "lg:mx-auto lg:w-full lg:max-w-[1232px] lg:px-14 lg:pt-12 lg:pb-16",
  /** Two columns on the Mac; on the phone the wrapper disappears and its children stack as before. */
  cols: "contents lg:grid lg:grid-cols-2 lg:items-start lg:gap-8",
  col: "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-8",
  page: "mx-auto flex min-h-dvh max-w-[480px] flex-col px-5 pt-14 pb-10",
  label: "px-1 text-[15px] font-semibold",
  hint: "px-1 text-[13px] text-muted",
  input:
    "h-[54px] w-full rounded-2xl bg-tint px-4 text-[17px] text-ink placeholder:text-muted outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
  primary:
    "flex min-h-14 w-full items-center justify-center rounded-full bg-accent text-[17px] font-semibold text-white transition-opacity disabled:opacity-50",
  secondary: "flex min-h-12 items-center justify-center rounded-full bg-tint px-5 text-[15px] font-semibold text-ink",
  link: "text-[15px] font-semibold text-accent-text",
  error: "rounded-2xl bg-accent-soft px-4 py-3 text-[15px] text-accent-text",
} as const;
