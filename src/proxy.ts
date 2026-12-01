import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, negotiateLocale } from "@/shared-kernel/locale";

/**
 * Two jobs on every page request:
 * 1. Language: URLs stay the same in both languages. The request is rewritten to `/es/…` or
 *    `/en/…` (the `app/[lang]` root segment) from the `locale` cookie the selector sets, falling
 *    back to Accept-Language and then Spanish.
 * 2. Keeps the Supabase session fresh: an expired access token is refreshed here and the new
 *    cookies are written to both the request (for this render) and the response (for the browser).
 *    This is an optimistic layer only; every screen and action still checks the principal.
 */
export async function proxy(request: NextRequest) {
  const locale = negotiateLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"));
  const target = request.nextUrl.clone();
  target.pathname = `/${locale}${request.nextUrl.pathname === "/" ? "" : request.nextUrl.pathname}`;
  const pass = () => NextResponse.rewrite(target, { request });

  if (process.env.DATA_BACKEND !== "supabase") return pass();

  let response = pass();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = pass();
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    },
  );
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  // Pages only: not the cron API, build files, or anything with a file extension (icons, sw.js,
  // manifest.webmanifest), which live outside `[lang]`.
  matcher: ["/((?!api/|_next/static|_next/image|.*\\.[A-Za-z0-9]+$).*)"],
};
