import { NextResponse, type NextRequest } from "next/server";
import { endSessionResponse } from "@/lib/auth/end-session";

// Sign out. POST only: a GET answers 405, so no external link can sign
// anyone out.
export async function POST(request: NextRequest) {
  // A form posted from another site is refused.
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return new NextResponse(null, { status: 403 });
  }
  return endSessionResponse(request);
}
