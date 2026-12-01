/**
 * Plain typed dictionaries, no library: each area of the app keeps its Spanish and English copy
 * side by side (src/app/i18n/messages/*.ts). Spanish is the source of truth; TypeScript makes the
 * English tree carry exactly the same keys.
 *
 * Copy is plain strings so it can live in client bundles: "{name}" placeholders are filled with
 * `format`, and counts use `{ one, other }` pairs through `plural`.
 */
export type Tree = { readonly [key: string]: string | Tree };

/** Same keys as `T`, any strings. */
export type Shape<T> = { readonly [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };

export type Plural = { readonly one: string; readonly other: string };

export const messages = <T extends Tree>(m: { es: T; en: Shape<T> }) => m;

export type Params = Record<string, string | number>;

/** "Hola {name}" + { name: "Ana" } → "Hola Ana". Unknown placeholders stay as they are. */
export function format(template: string, params: Params = {}): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in params ? String(params[key]) : whole));
}

/** `{ one: "1 gasto", other: "{n} gastos" }` → the right form, with {n} filled in. */
export function plural(forms: Plural, n: number, params: Params = {}): string {
  return format(n === 1 ? forms.one : forms.other, { n, ...params });
}
