import type { Metadata } from "next";
import { Suspense } from "react";
import { RangePicker } from "@/components/admin/AdminNav";
import { BarChart, Kpi } from "@/components/admin/Charts";
import { rangeOf, requireAdmin } from "@/lib/admin/access";
import { getOverview, type DayPoint } from "@/lib/admin/overview";
import { getSources } from "@/lib/admin/sources";
import { listAlerts } from "@/lib/admin/alerts";
import { cx } from "@/lib/cx";
import { sourceName } from "@/lib/source";
import Link from "next/link";

export const metadata: Metadata = { title: "Overview" };

type Props = { searchParams: Promise<{ range?: string | string[] }> };

export default function OverviewPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayLabel = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`;
const th = "px-3 py-2.5 text-left text-sm font-bold text-ink-muted whitespace-nowrap";
const td = "px-3 py-2.5 tabular-nums whitespace-nowrap";
const points = (xs: DayPoint[]) => xs.map((x) => ({ label: dayLabel(x.day), value: x.value }));

async function Overview({ searchParams }: Props) {
  await requireAdmin(); // the layout checks too, but pages load in parallel with it
  const range = await rangeOf((await searchParams).range);
  let o;
  try {
    o = await getOverview(range);
  } catch (e) {
    return <p className="rounded-2xl bg-warning-soft p-4">Couldn’t load the numbers ({(e as Error).message}).</p>;
  }
  const { kpi, charts } = o;
  const open = await listAlerts().then((a) => a.open).catch(() => []);
  const sources = await getSources(range).catch(() => null);
  const per = `previous ${range} days`;
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Overview</h1>
          <p className="mt-1 text-ink-muted">Last {range} days, compared with the {per}. {kpi.accounts.toLocaleString("en-US")} accounts in total.</p>
        </div>
        <RangePicker value={range} />
      </header>

      {open.length > 0 && (
        <Link href="/admin/alerts" className="mt-6 block rounded-2xl border-2 border-warning bg-warning-soft p-4 hover:opacity-90">
          <p className="font-bold">⚠ {open.length} open alert{open.length === 1 ? "" : "s"}: {open.map((a) => a.title).join(" · ")}</p>
          <p className="text-sm text-ink-muted">See Alerts →</p>
        </Link>
      )}
      <section aria-label="Key numbers" className="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="New sign-ups" value={kpi.signups[0]} prev={kpi.signups[1]} />
        <Kpi label="Active learners" value={kpi.active[0]} prev={kpi.active[1]} hint="Signed-in learners who practised at least once" />
        <Kpi label="Practice minutes" value={kpi.minutes[0]} prev={kpi.minutes[1]} format="min" />
        <Kpi label="Premium learners" value={kpi.premium} hint={`${kpi.newPremium[0]} new in this period`} />
        <Kpi label="AI spend" value={kpi.spend[0]} prev={kpi.spend[1]} format="usd" invert />
        <Kpi label="AI spend per active learner" value={kpi.active[0] ? kpi.spend[0] / kpi.active[0] : null} prev={kpi.active[1] ? kpi.spend[1] / kpi.active[1] : null} format="usd" invert />
        <Kpi label="AI calls that failed" value={kpi.failRate[0]} prev={kpi.failRate[1]} format="pct" invert hint="Includes calls the backup provider then answered" />
        <Kpi label="Minutes per active learner" value={kpi.active[0] ? kpi.minutes[0] / kpi.active[0] : null} prev={kpi.active[1] ? kpi.minutes[1] / kpi.active[1] : null} format="min" />
      </section>

      <section aria-label="Trends" className="mt-6 grid gap-4 xl:grid-cols-2">
        <BarChart title="Active learners per day" data={points(charts.active)} />
        <BarChart title="Practice minutes per day" data={points(charts.minutes)} format="min" />
        <BarChart title="New sign-ups per day" data={points(charts.signups)} />
        <BarChart title="AI spend per day" data={points(charts.spend)} format="usd" note="Claude calls; Gemini counts once its price is set" />
      </section>

      <section aria-labelledby="sources" className="mt-6 overflow-x-auto rounded-2xl border-2 border-line bg-surface p-5">
        <h2 id="sources" className="font-display text-xl">Where new learners came from</h2>
        <p className="text-sm text-ink-muted">Everyone who signed up in the last {range} days. “Back after a week” looks only at those who joined 7 or more days ago.</p>
        {!sources ? <p className="mt-3">Couldn’t load this. If it’s new here, run the database update (npm run db:migrate).</p> : (
          <table className="mt-3 w-full">
            <thead><tr className="border-b-2 border-line"><th className={th}>Came from</th><th className={th}>New learners</th><th className={th}>Finished a lesson</th><th className={th}>Back after a week</th></tr></thead>
            <tbody>
              {sources.length === 0 && <tr><td className={td} colSpan={4}>No sign-ups yet.</td></tr>}
              {sources.map((s) => (
                <tr key={s.source ?? ""} className="border-b border-line last:border-0">
                  <td className={cx(td, "font-bold")}>{sourceName(s.source)}</td><td className={td}>{s.learners.toLocaleString("en-US")}</td>
                  <td className={td}>{s.finished.toLocaleString("en-US")} ({Math.round((s.finished / s.learners) * 100)}%)</td>
                  <td className={td}>{s.week ? `${s.stayed} of ${s.week}` : <span className="text-ink-muted">Too early</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
