import "server-only";
import { connectDB } from "@/lib/db/connect";
import { Order } from "@/models";
import { PageView } from "@/models/PageView";

const TZ = "Asia/Kolkata";
type Row = { name: string; value: number; visitors?: number };

/** Admin → Visitors: who came, from where, on what, and which pages they saw. */
export async function getVisitorAnalytics(days: number) {
  await connectDB();
  const now = new Date();
  const from = new Date(now.getTime() - days * 864e5);
  const prevFrom = new Date(from.getTime() - days * 864e5);
  const inRange = { createdAt: { $gte: from, $lte: now } };

  const totals = async (match: object) => {
    const [r] = await PageView.aggregate<{ views: number; visitors: number; sessions: number }>([
      { $match: match },
      { $group: { _id: null, views: { $sum: 1 }, v: { $addToSet: "$visitorId" }, sessions: { $sum: { $cond: ["$isEntry", 1, 0] } } } },
      { $project: { _id: 0, views: 1, visitors: { $size: "$v" }, sessions: 1 } },
    ]);
    return r ?? { views: 0, visitors: 0, sessions: 0 };
  };
  const top = (field: string, entriesOnly = false, limit = 10) =>
    PageView.aggregate<Row>([
      { $match: { ...inRange, ...(entriesOnly ? { isEntry: true } : {}), [field]: { $nin: [null, ""] } } },
      { $group: { _id: `$${field}`, value: { $sum: 1 }, v: { $addToSet: "$visitorId" } } },
      { $sort: { value: -1 } },
      { $limit: limit },
      { $project: { _id: 0, name: "$_id", value: 1, visitors: { $size: "$v" } } },
    ]);

  const [current, previous, live, daily, pages, landing, sources, referrers, devices, browsers, os, countries, cities, orders, signedIn] = await Promise.all([
    totals(inRange),
    totals({ createdAt: { $gte: prevFrom, $lt: from } }),
    PageView.distinct("visitorId", { createdAt: { $gte: new Date(now.getTime() - 5 * 60 * 1000) } }),
    PageView.aggregate<{ _id: string; views: number; visitors: number }>([
      { $match: inRange },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: TZ } }, views: { $sum: 1 }, v: { $addToSet: "$visitorId" } } },
      { $project: { views: 1, visitors: { $size: "$v" } } },
    ]),
    top("path"),
    top("path", true),
    top("source", true),
    top("referrerHost", true),
    top("device", true),
    top("browser", true),
    top("os", true),
    top("country", true),
    top("city", true),
    Order.countDocuments({ createdAt: { $gte: from, $lte: now }, paymentStatus: { $in: ["PAID", "REFUNDED", "PARTIALLY_REFUNDED"] } }),
    PageView.distinct("visitorId", { ...inRange, signedIn: true }),
  ]);

  // One bar per day, including days with no visits.
  const byDay = new Map(daily.map((d) => [d._id, d]));
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
  const series = Array.from({ length: days }, (_, i) => {
    const key = fmt.format(new Date(now.getTime() - (days - 1 - i) * 864e5));
    const d = byDay.get(key);
    return { date: key, visitors: d?.visitors ?? 0, views: d?.views ?? 0 };
  });

  const change = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : null);
  return {
    days,
    visitors: current.visitors,
    views: current.views,
    sessions: current.sessions,
    pagesPerVisit: current.sessions ? Math.round((current.views / current.sessions) * 10) / 10 : 0,
    liveNow: live.length,
    signedInVisitors: signedIn.length,
    orders,
    conversion: current.visitors ? Math.round((orders / current.visitors) * 1000) / 10 : 0,
    change: { visitors: change(current.visitors, previous.visitors), views: change(current.views, previous.views), sessions: change(current.sessions, previous.sessions) },
    series,
    pages,
    landing,
    sources,
    referrers,
    devices,
    browsers,
    os,
    countries: countries.map((c) => ({ ...c, name: countryName(c.name) })),
    cities,
  };
}
export type VisitorAnalytics = Awaited<ReturnType<typeof getVisitorAnalytics>>;

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
function countryName(code: string) {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}
