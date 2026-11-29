import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { env } from "@/config/env";
import { getCurrentUser } from "@/lib/auth/guards";
import { connectDB } from "@/lib/db/connect";
import { describeAgent, isBot, trafficSource } from "@/lib/visitor-source";
import { PageView } from "@/models/PageView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VISITOR = "nb_vid";
const SESSION = "nb_sid";
const SOURCE = "nb_src";
const SESSION_MS = 30 * 60 * 1000;
const id = () => randomBytes(12).toString("hex");

/**
 * Storefront page view (sent by <PageTracker>). Anonymous visitor and session
 * cookies; owner visits, bots and admin pages are not counted.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { path?: unknown; referrer?: unknown; utmSource?: unknown; utmCampaign?: unknown } | null;
  const path = typeof body?.path === "string" ? body.path.split("?")[0]!.slice(0, 300) : "";
  if (!path.startsWith("/") || path.startsWith("/admin") || path.startsWith("/api")) return new NextResponse(null, { status: 204 });

  const h = await headers();
  const ua = h.get("user-agent") ?? "";
  if (isBot(ua)) return new NextResponse(null, { status: 204 });
  const user = await getCurrentUser().catch(() => null);
  if (user?.role === "owner") return new NextResponse(null, { status: 204 });

  const jar = await cookies();
  const visitorId = jar.get(VISITOR)?.value || id();
  const existingSession = jar.get(SESSION)?.value;
  const isEntry = !existingSession;
  const sessionId = existingSession || id();

  const ownHost = new URL(env().NEXT_PUBLIC_APP_URL).hostname.replace(/^www\./, "");
  const str = (v: unknown, n: number) => (typeof v === "string" && v ? v.slice(0, n) : undefined);
  const fresh = trafficSource(str(body?.referrer, 500), str(body?.utmSource, 60), ownHost);
  // Later pages of the same visit keep the visit's source.
  const source = isEntry ? fresh.source : decodeURIComponent(jar.get(SOURCE)?.value ?? "") || "Direct";
  const city = h.get("x-vercel-ip-city");

  await connectDB();
  await PageView.create({
    path,
    visitorId,
    sessionId,
    isEntry,
    source,
    referrerHost: isEntry ? fresh.referrerHost : undefined,
    utmCampaign: isEntry ? str(body?.utmCampaign, 80) : undefined,
    ...describeAgent(ua),
    country: h.get("x-vercel-ip-country") ?? undefined,
    city: city ? decodeURIComponent(city) : undefined,
    signedIn: Boolean(user),
  });

  const res = new NextResponse(null, { status: 204 });
  const secure = env().NODE_ENV === "production";
  res.cookies.set(VISITOR, visitorId, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 400 * 24 * 3600 });
  res.cookies.set(SESSION, sessionId, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_MS / 1000 });
  res.cookies.set(SOURCE, encodeURIComponent(source), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_MS / 1000 });
  return res;
}
