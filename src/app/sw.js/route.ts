import { APP_VERSION } from "@/lib/app-version";
import { serviceWorkerSource } from "@/lib/service-worker";

export function GET(): Response {
  // The commit tells one deployment from the next; without it (local, CI) the
  // version of the app.
  const version = process.env.VERCEL_GIT_COMMIT_SHA || APP_VERSION;
  return new Response(serviceWorkerSource(version), {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
