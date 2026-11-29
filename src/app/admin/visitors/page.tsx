import { Card, PageHeader, Tabs } from "@/components/admin/ui";
import { VisitorsChart } from "@/components/admin/visitors-chart";
import { getVisitorAnalytics } from "@/services/admin/visitor-analytics.service";

export const metadata = { title: "Visitors" };
export const dynamic = "force-dynamic";

const RANGES = [7, 30, 90] as const;

export default async function VisitorsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const sp = await searchParams;
  const days = RANGES.includes(Number(sp.days) as (typeof RANGES)[number]) ? Number(sp.days) : 30;
  const a = await getVisitorAnalytics(days);

  return (
    <>
      <PageHeader
        title="Visitors"
        description="Who visits the shop, where they come from and what they look at. Anonymous (no names or IP addresses); your own visits while signed in as owner aren't counted."
      />
      <Tabs current={String(days)} items={RANGES.map((d) => ({ value: String(d), label: `Last ${d} days`, href: `/admin/visitors?days=${d}` }))} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Visitors" value={a.visitors} change={a.change.visitors} hint="different people (devices)" />
        <Stat label="Visits" value={a.sessions} change={a.change.sessions} hint="a visit ends after 30 min idle" />
        <Stat label="Page views" value={a.views} change={a.change.views} hint={`${a.pagesPerVisit} pages per visit`} />
        <Stat label="Online now" value={a.liveNow} hint="active in the last 5 minutes" />
        <Stat label="Paid orders" value={a.orders} hint={`${a.conversion}% of visitors bought`} />
        <Stat label="Signed-in visitors" value={a.signedInVisitors} hint="customers with an account" />
      </div>

      <Card title={`Visitors per day · last ${days} days`} className="mb-6">
        {a.views === 0 ? <Empty /> : <VisitorsChart data={a.series} />}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <List title="Where visitors come from" rows={a.sources} unit="visits" hint="Google, Instagram, WhatsApp… Links with ?utm_source=… are named after it. “Direct” = typed the address, a bookmark, or an app that hides the link (often WhatsApp)." />
        <List title="Referring websites" rows={a.referrers} unit="visits" />
        <List title="Most viewed pages" rows={a.pages} unit="views" path />
        <List title="Landing pages (first page of a visit)" rows={a.landing} unit="visits" path />
        <List title="Devices" rows={a.devices} unit="visits" />
        <List title="Browsers" rows={a.browsers} unit="visits" />
        <List title="Operating systems" rows={a.os} unit="visits" />
        <List title="Countries" rows={a.countries} unit="visits" />
        <List title="Cities" rows={a.cities} unit="visits" />
      </div>
    </>
  );
}

function Stat({ label, value, change, hint }: { label: string; value: number; change?: number | null; hint?: string }) {
  return (
    <div className="rounded-lg border border-line bg-paper/60 p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="font-display text-3xl tabular-nums">{value.toLocaleString("en-IN")}</span>
        {change !== undefined && change !== null && (
          <span className={`text-xs font-medium ${change > 0 ? "text-ready" : change < 0 ? "text-danger" : "text-muted"}`}>
            {change > 0 ? "▲" : change < 0 ? "▼" : "•"} {Math.abs(change)}% <span className="sr-only">vs the previous period</span>
          </span>
        )}
      </p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function List({ title, rows, unit, path, hint }: { title: string; rows: { name: string; value: number }[]; unit: string; path?: boolean; hint?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((n, r) => n + r.value, 0);
  return (
    <Card title={title}>
      {hint && <p className="-mt-1 mb-3 text-xs text-muted">{hint}</p>}
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No data yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.name} className="relative flex items-center justify-between gap-3 overflow-hidden rounded px-2 py-1.5 text-sm">
              <span aria-hidden className="absolute inset-y-0 left-0 rounded bg-accent/15" style={{ width: `${(r.value / max) * 100}%` }} />
              <span className={`relative min-w-0 truncate ${path ? "font-mono text-[13px]" : ""}`} title={r.name}>{r.name}</span>
              <span className="relative shrink-0 tabular-nums text-muted">
                <span className="font-medium text-ink">{r.value.toLocaleString("en-IN")}</span> {r.value === 1 ? unit.replace(/s$/, "") : unit} · {total ? Math.round((r.value / total) * 100) : 0}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Empty() {
  return <p className="py-10 text-center text-sm text-muted">No visits recorded yet. Visits start counting as soon as this update is live.</p>;
}
