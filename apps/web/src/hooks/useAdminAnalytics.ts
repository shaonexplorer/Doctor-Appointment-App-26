'use client';

/**
 * TanStack Query hook for the Admin Analytics overview.
 *
 * There is no dedicated admin analytics endpoint, so metrics are composed
 * from existing APIs in a single cached query:
 * - userApi.listUsers({ limit: 1000 })        -> role counts & registration growth
 * - appointmentApi.listAppointments({ limit: 1000 }) -> appointment mix,
 *                                                       revenue & utilization
 *
 * The date range (Today / 7 days / 30 days / 3 months / 6 months / Custom)
 * is applied client-side so switching periods never triggers a refetch.
 * Follows the same conventions as hooks/useAdminDashboard.ts.
 */

import { useQuery } from '@tanstack/react-query';
import { userApi, appointmentApi, type UserListItem, type AppointmentResponse } from '@/lib/api';

// ---------------------------------------------------------------------------
// Query keys
// ---------------------------------------------------------------------------

export const adminAnalyticsKeys = {
  all: ['adminAnalytics'] as const,
  data: () => [...adminAnalyticsKeys.all, 'data'] as const,
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AdminAnalyticsStats {
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  noShowAppointments: number;
  totalRevenue: number;
  activeDoctors: number;
  activePatients: number;
}

export interface AdminAnalyticsTrends {
  totalAppointments: string;
  completedAppointments: string;
  cancelledAppointments: string;
  noShowAppointments: string;
  totalRevenue: string;
  activeDoctors: string;
  activePatients: string;
}

export interface AdminAnalyticsData {
  stats: AdminAnalyticsStats;
  trends: AdminAnalyticsTrends;
  appointmentsOverTime: Array<{ name: string; total: number; completed: number }>;
  statusDistribution: Array<{ name: string; value: number; color: string }>;
  specialties: Array<{ name: string; value: number }>;
  revenueOverTime: Array<{ name: string; amount: number }>;
  utilization: Array<{ name: string; value: number }>;
  registrations: Array<{ name: string; patients: number }>;
  payments: Array<{ name: string; value: number; color: string }>;
  highlights: string[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const RANGE_WINDOW_DAYS: Record<string, number> = {
  Today: 1,
  '7 days': 7,
  '30 days': 30,
  '3 months': 90,
  '6 months': 180,
  Custom: 30,
};

const STATUS_LABELS: Record<string, string> = {
  SCHEDULED: 'Scheduled',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
};

const STATUS_COLORS: Record<string, string> = {
  SCHEDULED: 'var(--primary)',
  COMPLETED: 'var(--success)',
  CANCELLED: 'var(--destructive)',
  NO_SHOW: 'var(--destructive)',
};

const PAYMENT_LABELS: Record<string, string> = {
  PAID: 'Paid',
  PENDING: 'Pending',
  REFUNDED: 'Refunded',
};

const PAYMENT_COLORS: Record<string, string> = {
  PAID: 'var(--success)',
  PENDING: 'var(--warning)',
  REFUNDED: 'var(--destructive)',
};

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function startOfDay(date: Date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Inclusive [start, end] window for the selected range (local dates). */
function getRangeWindow(range: string): { start: Date; end: Date } | null {
  const days = RANGE_WINDOW_DAYS[range];
  if (days === undefined) return null;
  const end = startOfDay(new Date());
  end.setHours(23, 59, 59, 999);
  const start = new Date(end);
  start.setDate(start.getDate() - days + 1);
  return { start, end };
}

/** Same-length window immediately preceding the current range. */
function getPreviousWindow(range: string): { start: Date; end: Date } | null {
  const current = getRangeWindow(range);
  if (!current) return null;
  const durationMs = current.end.getTime() - current.start.getTime();
  const end = new Date(current.start.getTime() - 1);
  end.setHours(23, 59, 59, 999);
  const start = new Date(end.getTime() - durationMs);
  return { start, end };
}

function inWindow(date: Date, window: { start: Date; end: Date }): boolean {
  return date >= window.start && date <= window.end;
}

function formatCountChange(current: number, previous: number): string {
  if (current === 0 && previous === 0) return '—';
  const delta = current - previous;
  return delta >= 0 ? `+${delta} vs prior` : `${delta} vs prior`;
}

function formatPctChange(current: number, previous: number): string {
  if (current === 0 && previous === 0) return '—';
  if (previous === 0) return current > 0 ? `+${current} vs prior` : '—';
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct >= 0 ? '+' : ''}${pct}% vs prior`;
}

/** Daily buckets for the selected range, aggregated from windowed appointments. */
function buildDailySeries(appointments: AppointmentResponse[], range: string) {
  const days = RANGE_WINDOW_DAYS[range] ?? 30;
  const today = startOfDay(new Date());
  const buckets = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    buckets.push({ date: d, total: 0, completed: 0, revenue: 0 });
  }
  for (const a of appointments) {
    const d = startOfDay(new Date(a.slot.startTime));
    const b = buckets.find((bucket) => bucket.date.getTime() === d.getTime());
    if (!b) continue;
    b.total += 1;
    if (a.status === 'COMPLETED') b.completed += 1;
    if (a.paymentStatus === 'PAID') b.revenue += a.doctorProfile?.fee ?? 0;
  }
  return buckets;
}

function formatDayLabel(date: Date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function buildStatusDistribution(appointments: AppointmentResponse[]) {
  const counts = appointments.reduce<Record<string, number>>((acc, a) => {
    acc[a.status] = (acc[a.status] ?? 0) + 1;
    return acc;
  }, {});
  return Object.entries(counts)
    .map(([key, value]) => ({
      name: STATUS_LABELS[key] ?? key,
      value,
      color: STATUS_COLORS[key] ?? 'var(--primary)',
    }))
    .sort((a, b) => b.value - a.value);
}

function buildSpecialties(appointments: AppointmentResponse[]) {
  const counts = appointments.reduce<Record<string, number>>((acc, a) => {
    const specialty = a.doctorProfile?.specialty ?? 'General Medicine';
    acc[specialty] = (acc[specialty] ?? 0) + 1;
    return acc;
  }, {});
  return Object.entries(counts)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
}

function buildUtilization(appointments: AppointmentResponse[]) {
  const bySpecialty = appointments.reduce<Record<string, AppointmentResponse[]>>((acc, a) => {
    const specialty = a.doctorProfile?.specialty ?? 'General Medicine';
    (acc[specialty] ??= []).push(a);
    return acc;
  }, {});
  return Object.entries(bySpecialty)
    .map(([name, apps]) => {
      const booked = apps.filter(
        (a) => a.status === 'SCHEDULED' || a.status === 'COMPLETED'
      ).length;
      const value = apps.length > 0 ? Math.round((booked / apps.length) * 100) : 0;
      return { name, value };
    })
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
}

function getMonthLabels(monthsBack: number) {
  const now = new Date();
  const result: Array<{ key: string; label: string; start: Date }> = [];
  for (let i = monthsBack; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth() - i, 1));
    result.push({
      key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      label: MONTH_NAMES[d.getUTCMonth()],
      start: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)),
    });
  }
  return result;
}

function getMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function buildRegistrations(users: UserListItem[]) {
  const months = getMonthLabels(5);
  const counts = new Map(months.map((m) => [m.key, 0]));
  const cutoff = months[0].start;
  for (const user of users) {
    const d = new Date(user.createdAt);
    if (d < cutoff) continue;
    const count = counts.get(getMonthKey(d));
    if (count !== undefined) counts.set(getMonthKey(d), count + 1);
  }
  return months.map((m) => ({ name: m.label, patients: counts.get(m.key) ?? 0 }));
}

function buildPayments(appointments: AppointmentResponse[]) {
  const counts = appointments.reduce<Record<string, number>>((acc, a) => {
    acc[a.paymentStatus] = (acc[a.paymentStatus] ?? 0) + 1;
    return acc;
  }, {});
  return Object.entries(counts)
    .map(([key, value]) => ({
      name: PAYMENT_LABELS[key] ?? key,
      value,
      color: PAYMENT_COLORS[key] ?? 'var(--primary)',
    }))
    .sort((a, b) => b.value - a.value);
}

function buildHighlights(
  stats: AdminAnalyticsStats,
  specialties: AdminAnalyticsData['specialties'],
  payments: AdminAnalyticsData['payments'],
  range: string
): string[] {
  const total = stats.totalAppointments;
  const completedPct = total > 0 ? Math.round((stats.completedAppointments / total) * 100) : 0;
  const paidItem = payments.find((p) => p.name === 'Paid');
  const paidPct = total > 0 && paidItem ? Math.round((paidItem.value / total) * 100) : 0;
  const topSpecialty = specialties[0];

  const highlights: string[] = [];
  if (total > 0) {
    highlights.push(
      `${completedPct}% of appointments in the ${range.toLowerCase()} were completed.`
    );
  }
  if (topSpecialty) {
    highlights.push(
      `${topSpecialty.name} leads specialty demand with ${topSpecialty.value} appointments.`
    );
  }
  if (total > 0) {
    highlights.push(`${paidPct}% of payments are collected successfully.`);
  }
  highlights.push(
    `The network includes ${stats.activeDoctors} doctors and ${stats.activePatients} patients.`
  );
  return highlights;
}

// ---------------------------------------------------------------------------
// Pure computation (range-aware — no refetch when the range changes)
// ---------------------------------------------------------------------------

export function computeAdminAnalytics(
  users: UserListItem[],
  appointments: AppointmentResponse[],
  range: string
): AdminAnalyticsData {
  const window = getRangeWindow(range);
  const previousWindow = getPreviousWindow(range);

  const current = window
    ? appointments.filter((a) => inWindow(new Date(a.slot.startTime), window))
    : appointments;
  const previous = previousWindow
    ? appointments.filter((a) => inWindow(new Date(a.slot.startTime), previousWindow))
    : [];

  const completedCurrent = current.filter((a) => a.status === 'COMPLETED').length;
  const cancelledCurrent = current.filter((a) => a.status === 'CANCELLED').length;
  const noShowCurrent = current.filter((a) => a.status === 'NO_SHOW').length;
  const revenueCurrent = current.reduce(
    (sum, a) => sum + (a.paymentStatus === 'PAID' ? (a.doctorProfile?.fee ?? 0) : 0),
    0
  );

  const previousCompleted = previous.filter((a) => a.status === 'COMPLETED').length;
  const previousCancelled = previous.filter((a) => a.status === 'CANCELLED').length;
  const previousNoShow = previous.filter((a) => a.status === 'NO_SHOW').length;
  const previousRevenue = previous.reduce(
    (sum, a) => sum + (a.paymentStatus === 'PAID' ? (a.doctorProfile?.fee ?? 0) : 0),
    0
  );

  const newDoctorsCurrent = window
    ? users.filter((u) => u.userType === 'DOCTOR' && inWindow(new Date(u.createdAt), window)).length
    : 0;
  const newDoctorsPrevious = previousWindow
    ? users.filter(
        (u) => u.userType === 'DOCTOR' && inWindow(new Date(u.createdAt), previousWindow)
      ).length
    : 0;
  const newPatientsCurrent = window
    ? users.filter((u) => u.userType === 'PATIENT' && inWindow(new Date(u.createdAt), window))
        .length
    : 0;
  const newPatientsPrevious = previousWindow
    ? users.filter(
        (u) => u.userType === 'PATIENT' && inWindow(new Date(u.createdAt), previousWindow)
      ).length
    : 0;

  const stats: AdminAnalyticsStats = {
    totalAppointments: current.length,
    completedAppointments: completedCurrent,
    cancelledAppointments: cancelledCurrent,
    noShowAppointments: noShowCurrent,
    totalRevenue: revenueCurrent,
    activeDoctors: users.filter((u) => u.userType === 'DOCTOR').length,
    activePatients: users.filter((u) => u.userType === 'PATIENT').length,
  };

  const trends: AdminAnalyticsTrends = {
    totalAppointments: formatCountChange(current.length, previous.length),
    completedAppointments: formatCountChange(completedCurrent, previousCompleted),
    cancelledAppointments: formatCountChange(cancelledCurrent, previousCancelled),
    noShowAppointments: formatCountChange(noShowCurrent, previousNoShow),
    totalRevenue: formatPctChange(revenueCurrent, previousRevenue),
    activeDoctors: formatCountChange(newDoctorsCurrent, newDoctorsPrevious),
    activePatients: formatCountChange(newPatientsCurrent, newPatientsPrevious),
  };

  const daily = buildDailySeries(current, range);
  const specialties = buildSpecialties(current);
  const payments = buildPayments(current);

  return {
    stats,
    trends,
    appointmentsOverTime: daily.map((b) => ({
      name: formatDayLabel(b.date),
      total: b.total,
      completed: b.completed,
    })),
    statusDistribution: buildStatusDistribution(current),
    specialties,
    revenueOverTime: daily.map((b) => ({ name: formatDayLabel(b.date), amount: b.revenue / 1000 })),
    utilization: buildUtilization(current),
    registrations: buildRegistrations(users),
    payments,
    highlights: buildHighlights(stats, specialties, payments, range),
  };
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAdminAnalytics() {
  return useQuery({
    queryKey: adminAnalyticsKeys.data(),
    queryFn: async (): Promise<{
      users: UserListItem[];
      appointments: AppointmentResponse[];
    }> => {
      const [usersRes, appointmentsRes] = await Promise.all([
        userApi.listUsers({ limit: 1000 }),
        appointmentApi.listAppointments({ limit: 1000 }),
      ]);
      return {
        users: usersRes.data ?? [],
        appointments: appointmentsRes.data ?? [],
      };
    },
    staleTime: 60 * 1000, // 1 minute
    gcTime: 5 * 60 * 1000, // 5 minutes
    retry: 1,
    refetchOnWindowFocus: false,
  });
}
