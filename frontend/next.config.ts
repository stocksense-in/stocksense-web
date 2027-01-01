import type { NextConfig } from "next";
import { chargesExplained, LESSONS, lessonsOn, tryOf } from "./lib/course";
import { chargesInHindi, HINDI, TRANSLATED_ON } from "./lib/courseHindi";
import { hindiChecked, hindiNotReady, pairUp } from "./lib/courseLang";
import { apiOrigin, securityHeaders } from "./lib/headers";
import { notReady } from "./lib/legal";
import { CHARGES } from "./lib/paper";
import { TEXT_DAY } from "./lib/rules";
import { legalApproved } from "./lib/seo";

const production = process.env.NODE_ENV === "production";

// A name for this build. It goes into /sw.js, so that browsers see a new file and take the new version (lib/offline.ts).
// Kept in the environment because Next.js may read this file more than once in one build.
process.env.NEXT_PUBLIC_BUILD ||= Date.now().toString(36);

// These are written into the pages when they are built. Without the first, a public site would ask the visitor's own
// computer for its data; without the second, its links in search results would point there too.
if (process.env.VERCEL_ENV === "production") {
  for (const name of ["NEXT_PUBLIC_API_URL", "NEXT_PUBLIC_SITE_URL"]) {
    if (!process.env[name]?.startsWith("https://")) throw new Error(`Set ${name} to an https:// address (docs/launch-checklist.md)`);
  }
}

// The terms, privacy policy and disclaimer can't go out as approved with holes in them.
const missing = legalApproved() ? notReady() : null;
if (missing) throw new Error(missing);

// Nor can the Hindi lessons as checked, while one of them says something else than its English.
const untrue = hindiChecked() ? hindiNotReady(pairUp(LESSONS, lessonsOn(TRANSLATED_ON), HINDI, tryOf, { en: chargesExplained(CHARGES), hi: chargesInHindi(CHARGES) })) : null;
if (untrue) throw new Error(untrue);

const nextConfig: NextConfig = {
  // The sentences about tax and charges are written for the day of the build (lib/rules.ts), on the server and in the browser alike.
  env: { NEXT_PUBLIC_BUILD: process.env.NEXT_PUBLIC_BUILD, NEXT_PUBLIC_RULES_DAY: TEXT_DAY },
  // The repo root AGENTS.md already carries the Next.js notes; don't generate copies in frontend/.
  agentRules: false,
  poweredByHeader: false,
  // Companies live at /stocks/INFY; somebody who shortens that address gets the list. Other old addresses: proxy.ts.
  redirects: async () => [{ source: "/stocks", destination: "/screener", permanent: false }],
  // Development needs eval and web sockets, which the policy forbids.
  headers: async () => (production ? [
    { source: "/(.*)", headers: securityHeaders([apiOrigin(process.env.NEXT_PUBLIC_API_URL), apiOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL, "")]) },
    // Asked for anew every time, or an update and the off switch would reach people late.
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
  ] : []),
};

export default nextConfig;
