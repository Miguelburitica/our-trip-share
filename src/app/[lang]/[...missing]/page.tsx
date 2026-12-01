import { notFound } from "next/navigation";

/** Always throws notFound(), so there is no shell to validate for instant navigation. */
export const instant = false;

/** Any URL no route matches gets the translated not-found screen of `[lang]`. */
export default function Missing() {
  notFound();
}
