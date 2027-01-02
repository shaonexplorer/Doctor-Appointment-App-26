'use client';

import { useMemo, useState, type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarDays, Download, TrendingUp, AlertTriangle } from 'lucide-react';
import { useAdminAnalytics, computeAdminAnalytics } from '@/hooks/useAdminAnalytics';

const ranges = ['Today', '7 days', '30 days', '3 months', '6 months', 'Custom'];

export function AdminAnalytics() {
  const [range, setRange] = useState('30 days');
  const [notice, setNotice] = useState('');
  const rangeLabel = useMemo(
    () => (range === 'Custom' ? 'Sep 1 – Sep 21, 2026' : `Last ${range.toLowerCase()}`),
    [range]
  );

  const { data, isPending, isError, error, refetch } = useAdminAnalytics();
  const analytics = useMemo(
    () => computeAdminAnalytics(data?.users ?? [], data?.appointments ?? [], range),
    [data, range]
  );

  if (isError) {
    return <AnalyticsError error={error} onRetry={refetch} />;
  }
  if (isPending && !data) {
    return <AnalyticsSkeleton />;
  }

  const {
    stats,
    trends,
    appointmentsOverTime,
    statusDistribution,
    specialties,
    revenueOverTime,
    utilization,
    registrations,
    payments,
    highlights,
  } = analytics;

  return (
    <div className="mt-8 space-y-5">
      <div className="border-border bg-card flex flex-col gap-3 rounded-2xl border p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm font-bold">
          <CalendarDays className="text-primary size-4" /> Analytics period{' '}
          <span className="text-muted-foreground font-normal">{rangeLabel}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {ranges.map((item) => (
            <button
              key={item}
              onClick={() => setRange(item)}
              className={`rounded-lg px-3 py-2 text-xs font-bold ${range === item ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-secondary'}`}
            >
              {item}
            </button>
          ))}
          <button
            onClick={() => setNotice('Analytics report export started')}
            className="border-border text-foreground inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold"
          >
            <Download className="size-3.5" /> Export
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
        <Metric
          title="Total appointments"
          value={stats.totalAppointments.toLocaleString()}
          trend={trends.totalAppointments}
        />
        <Metric
          title="Completed"
          value={stats.completedAppointments.toLocaleString()}
          trend={trends.completedAppointments}
        />
        <Metric
          title="Cancelled"
          value={stats.cancelledAppointments.toLocaleString()}
          trend={trends.cancelledAppointments}
          negative
        />
        <Metric
          title="No-shows"
          value={stats.noShowAppointments.toLocaleString()}
          trend={trends.noShowAppointments}
          negative
        />
        <Metric
          title="Revenue"
          value={`$${(stats.totalRevenue / 1000).toFixed(1)}K`}
          trend={trends.totalRevenue}
        />
        <Metric
          title="Active doctors"
          value={stats.activeDoctors.toLocaleString()}
          trend={trends.activeDoctors}
        />
        <Metric
          title="Active patients"
          value={stats.activePatients.toLocaleString()}
          trend={trends.activePatients}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_.65fr]">
        <Chart title="Appointments over time" subtitle="Volume and completed visits">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={appointmentsOverTime}>
              <Grid />
              <Axis />
              <Line
                type="monotone"
                dataKey="total"
                name="Appointments"
                stroke="var(--primary)"
                strokeWidth={3}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="completed"
                name="Completed"
                stroke="var(--success)"
                strokeWidth={2}
                dot={false}
              />
              <Tip />
              <Legend />
            </LineChart>
          </ResponsiveContainer>
        </Chart>
        <Chart title="Appointment status" subtitle="Share of all appointments">
          <Donut data={statusDistribution} />
        </Chart>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Chart title="Appointments by specialty" subtitle="Current period volume">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={specialties} layout="vertical" margin={{ left: 18, right: 18 }}>
              <Grid />
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="name"
                axisLine={false}
                tickLine={false}
                width={92}
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
              />
              <Bar
                dataKey="value"
                name="Appointments"
                fill="var(--primary)"
                radius={[0, 6, 6, 0]}
              />
              <Tip />
              <Legend />
            </BarChart>
          </ResponsiveContainer>
        </Chart>
        <Chart title="Revenue over time" subtitle="Revenue in thousands">
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={revenueOverTime}>
              <Grid />
              <Axis />
              <Area
                type="monotone"
                dataKey="amount"
                name="Revenue ($K)"
                stroke="var(--primary)"
                fill="var(--muted)"
                strokeWidth={3}
              />
              <Tip />
              <Legend />
            </AreaChart>
          </ResponsiveContainer>
        </Chart>
      </div>

      <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
        <Chart title="Doctor utilization" subtitle="Booked capacity by specialty">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={utilization} layout="vertical" margin={{ left: 18, right: 18 }}>
              <Grid />
              <XAxis type="number" domain={[0, 100]} unit="%" hide />
              <YAxis
                type="category"
                dataKey="name"
                axisLine={false}
                tickLine={false}
                width={92}
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
              />
              <Bar
                dataKey="value"
                name="Utilization"
                fill="var(--success)"
                radius={[0, 6, 6, 0]}
                label={{
                  position: 'right',
                  fontSize: 11,
                  fill: 'var(--muted-foreground)',
                  formatter: (v: number) => `${v}%`,
                }}
              />
              <Tip />
              <Legend />
            </BarChart>
          </ResponsiveContainer>
        </Chart>
        <Chart title="Patient registration growth" subtitle="New patient registrations">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={registrations}>
              <Grid />
              <Axis />
              <Line
                type="monotone"
                dataKey="patients"
                name="New patients"
                stroke="var(--warning)"
                strokeWidth={3}
                dot={{ r: 3, fill: 'var(--warning)' }}
              />
              <Tip />
              <Legend />
            </LineChart>
          </ResponsiveContainer>
        </Chart>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Chart title="Payment status" subtitle="Collected, pending, and refunded payments">
          <Donut data={payments} />
        </Chart>
        <div className="border-border bg-card rounded-2xl border p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <TrendingUp className="text-success size-4" />
            <h2 className="text-sm font-bold">Analytics highlights</h2>
          </div>
          <div className="mt-5 space-y-4">
            {highlights.map((item) => (
              <div key={item} className="flex gap-3 text-sm text-slate-500">
                <span className="bg-primary mt-2 size-2 shrink-0 rounded-full" />
                {item}
              </div>
            ))}
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="border-border bg-card fixed right-5 bottom-6 z-50 rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg"
        >
          {notice}
        </div>
      )}
    </div>
  );
}

function Metric({
  title,
  value,
  trend,
  negative = false,
}: {
  title: string;
  value: string;
  trend: string;
  negative?: boolean;
}) {
  return (
    <div className="border-border bg-card rounded-2xl p-4 shadow-sm">
      <p className="text-muted-foreground text-[11px] font-semibold">{title}</p>
      <p className="text-foreground mt-2 text-xl font-black">{value}</p>
      <p className={`mt-3 text-[11px] font-bold ${negative ? 'text-destructive' : 'text-primary'}`}>
        {trend} vs prior
      </p>
    </div>
  );
}

function Chart({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className="border-border bg-card min-w-0 rounded-2xl p-5 shadow-sm">
      <h2 className="text-foreground text-sm font-bold">{title}</h2>
      <p className="mt-1 text-[11px] text-slate-500">{subtitle}</p>
      <div className="mt-4 min-w-0">{children}</div>
    </section>
  );
}

function Grid() {
  return <CartesianGrid stroke="var(--muted)" vertical={false} />;
}

function Axis() {
  return (
    <>
      <XAxis
        dataKey="name"
        axisLine={false}
        tickLine={false}
        tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
      />
      <YAxis
        axisLine={false}
        tickLine={false}
        tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
      />
    </>
  );
}

function Tip() {
  return (
    <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', fontSize: 12 }} />
  );
}

function Donut({ data }: { data: { name: string; value: number; color: string }[] }) {
  return (
    <div className="flex min-h-[260px] items-center justify-center gap-5">
      <ResponsiveContainer width="55%" height={230}>
        <PieChart>
          <Pie data={data} dataKey="value" innerRadius={60} outerRadius={88} paddingAngle={3}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tip />
        </PieChart>
      </ResponsiveContainer>
      <div className="space-y-3">
        {data.map((item) => (
          <div key={item.name} className="flex items-center gap-2 text-xs text-slate-500">
            <span className="size-2 rounded-full" style={{ background: item.color }} />
            {item.name}
            <strong className="text-foreground ml-2">{item.value}%</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="mt-8 space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} className="bg-card border-border animate-pulse rounded-2xl border p-4">
            <div className="bg-muted mb-2 h-4 w-3/4 rounded" />
            <div className="bg-muted h-8 w-full rounded" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="bg-card border-border animate-pulse rounded-2xl border p-5">
          <div className="bg-muted mb-2 h-4 w-1/2 rounded" />
          <div className="bg-muted/40 h-[260px] w-full rounded-lg" />
        </div>
        <div className="bg-card border-border animate-pulse rounded-2xl border p-5">
          <div className="bg-muted mb-2 h-4 w-1/3 rounded" />
          <div className="bg-muted/40 h-[260px] w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}

function AnalyticsError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="mt-8 flex flex-col gap-5">
      <div className="border-border bg-card rounded-2xl border p-12 text-center shadow-sm">
        <AlertTriangle className="text-destructive mx-auto size-8" />
        <h2 className="text-destructive mt-4 font-bold">Failed to load analytics</h2>
        <p className="mt-2 text-sm text-slate-500">
          {error instanceof Error ? error.message : 'Could not load admin analytics data.'}
        </p>
        <button
          onClick={onRetry}
          className="bg-primary mt-6 rounded-xl px-4 py-2.5 text-xs font-bold text-white hover:opacity-90"
        >
          Retry
        </button>
      </div>
    </div>
  );
}
