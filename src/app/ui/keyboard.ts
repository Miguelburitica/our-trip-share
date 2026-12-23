/**
 * iOS only opens the keyboard when a field gets focus during the tap itself, but quick add mounts
 * after the navigation. So the tap on "+" focuses a throwaway field, and quick add's amount takes the
 * focus (and the open keyboard) from it. It removes itself then, or after a while if nothing did.
 */
export function openKeyboardEarly() {
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  const field = document.createElement("input");
  field.inputMode = "decimal";
  field.tabIndex = -1;
  field.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px";
  const drop = () => field.remove();
  field.addEventListener("blur", drop, { once: true });
  setTimeout(drop, 5_000);
  document.body.append(field);
  field.focus({ preventScroll: true });
}
