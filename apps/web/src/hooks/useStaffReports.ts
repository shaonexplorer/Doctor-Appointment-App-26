'use client';

/**
 * TanStack Query hooks for staff reports (Staff Portal)
 * Derives clinic-wide report metrics from appointment data
 */

import { useQuery } from '@tanstack/react-query';
import { appointmentApi, type DoctorAppointmentResponse } from '@/lib/api';

// Query keys for consistent caching
export const staffReportsKeys = {
  all: ['staff-reports'] as const,
  list: (range: string) => [...staffReportsKeys.all, 'list', range] as const,
};

export type RangeOption = 'Today' | 'This week' | 'This month' | 'Custom';

export interface StaffVolumePoint {
  name: string;
  appointments: number;
  completed: number;
}

export interface StaffSpecialtyPoint {
  name: string;
  value: number;
}

export interface StaffReportStats {
  totalAppointments: number;
  completedAppointments: number;
  noShowRate: number;
  collectedPayments: number;
  pendingPayments: number;
  totalAppointmentsTrend: string | null;
  completedAppointmentsTrend: string | null;
  noShowRateTrend: string | null;
  collectedPaymentsTrend: string | null;
}

export interface StaffReportsData {
  stats: StaffReportStats;
  volume: StaffVolumePoint[];
  specialties: StaffSpecialtyPoint[];
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function endOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

// Date range boundaries for each reporting period, calculated in the user's
// local timezone so "today"/"this week"/"this month" match the calendar view.
function periodBounds(range: RangeOption) {
  const now = new Date();
  const today = startOfDay(now);

  switch (range) {
    case 'Today': {
      const from = today;
      const to = endOfDay(today);
      const priorFrom = startOfDay(addDays(today, -1));
      const priorTo = endOfDay(priorFrom);
      return { from, to, priorFrom, priorTo };
    }
    case 'This week': {
      const weekStart = startOfDay(addDays(today, -today.getDay()));
      const from = weekStart;
      const to = endOfDay(addDays(weekStart, 6));
      const priorFrom = startOfDay(addDays(weekStart, -7));
      const priorTo = endOfDay(addDays(priorFrom, 6));
      return { from, to, priorFrom, priorTo };
    }
    case 'This month': {
      const monthStart = startOfDay(new Date(now.getFullYear(), now.getMonth(), 1));
      const monthEnd = endOfDay(new Date(now.getFullYear(), now.getMonth() + 1, 0));
      const daysInMonth = Math.ceil((monthEnd.getTime() - monthStart.getTime()) / 86400000) + 1;
      const from = monthStart;
      const to = monthEnd;
      const priorFrom = startOfDay(addDays(monthStart, -daysInMonth));
      const priorTo = endOfDay(addDays(priorFrom, daysInMonth - 1));
      return { from, to, priorFrom, priorTo };
    }
    default:
      return null;
  }
}

interface PeriodAggregates {
  total: number;
  completed: number;
  cancelled: number;
  noShow: number;
  collected: number;
  pending: number;
}

/**
 * Aggregate appointment totals for a single period from staff-scoped data.
 * Staff users see all appointments across doctors via GET /api/appointments/doctor.
 */
function aggregate(appointments: DoctorAppointmentResponse[]): PeriodAggregates {
  let completed = 0;
  let cancelled = 0;
  let noShow = 0;
  let collected = 0;
  let pending = 0;

  for (const a of appointments) {
    const fee = Number(a.doctorProfile?.fee || 0);
    if (a.paymentStatus === 'PAID') collected += fee;
    else if (a.paymentStatus === 'PENDING') pending += fee;

    switch (a.status) {
      case 'COMPLETED':
        completed += 1;
        break;
      case 'CANCELLED':
        cancelled += 1;
        break;
      case 'NO_SHOW':
        noShow += 1;
        break;
    }
  }

  return { total: appointments.length, completed, cancelled, noShow, collected, pending };
}

function formatTrend(delta: number | null): string | null {
  if (delta === null) return null;
  const abs = Math.abs(delta).toFixed(1);
  return delta >= 0 ? `+${abs}%` : `-${abs}%`;
}

function computeStats(
  current: DoctorAppointmentResponse[],
  prior: DoctorAppointmentResponse[],
  totalFromMeta: number
): StaffReportStats {
  const cur = aggregate(current);
  const prev = aggregate(prior);

  // Use the paginated total for the headline number (accurate even when the
  // page is capped), derived aggregates come from the fetched page.
  const total = totalFromMeta ?? cur.total;
  const noShowRate = total > 0 ? (cur.noShow / total) * 100 : 0;
  const prevTotal = prev.total > 0 ? prev.total : 1;
  const prevNoShowRate = (prev.noShow / prevTotal) * 100;

  return {
    totalAppointments: total,
    completedAppointments: cur.completed,
    noShowRate,
    collectedPayments: cur.collected,
    pendingPayments: cur.pending,
    totalAppointmentsTrend: formatTrend(
      prev.total > 0 ? ((cur.total - prev.total) / prev.total) * 100 : null
    ),
    completedAppointmentsTrend: formatTrend(
      prev.completed > 0 ? ((cur.completed - prev.completed) / prev.completed) * 100 : null
    ),
    // Expressed as percentage points change vs prior period
    noShowRateTrend: formatTrend(prev.total > 0 ? noShowRate - prevNoShowRate : null),
    collectedPaymentsTrend: formatTrend(
      prev.collected > 0 ? ((cur.collected - prev.collected) / prev.collected) * 100 : null
    ),
  };
}

/**
 * Daily appointment volume (booked vs completed) for the reporting period.
 */
function computeVolume(
  appointments: DoctorAppointmentResponse[],
  from: Date,
  to: Date
): StaffVolumePoint[] {
  const byDay = new Map<string, { appointments: number; completed: number }>();
  let day = new Date(from);
  while (day <= to) {
    byDay.set(day.toISOString().split('T')[0], { appointments: 0, completed: 0 });
    day = addDays(day, 1);
  }

  for (const a of appointments) {
    const dayKey = new Date(a.slot.startTime).toISOString().split('T')[0];
    const entry = byDay.get(dayKey);
    if (!entry) continue;
    entry.appointments += 1;
    if (a.status === 'COMPLETED') entry.completed += 1;
  }

  return [...byDay.entries()].map(([date, counts]) => ({
    name: new Date(date).toLocaleDateString('en-US', { weekday: 'short' }),
    appointments: counts.appointments,
    completed: counts.completed,
  }));
}

/**
 * Top 5 specialties by appointment count for the reporting period.
 */
function computeSpecialties(appointments: DoctorAppointmentResponse[]): StaffSpecialtyPoint[] {
  const bySpecialty = new Map<string, number>();
  for (const a of appointments) {
    const specialty = a.doctorProfile?.specialty || 'Unknown';
    bySpecialty.set(specialty, (bySpecialty.get(specialty) || 0) + 1);
  }

  return [...bySpecialty.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, value]) => ({ name, value }));
}

function emptyData(): StaffReportsData {
  return {
    stats: {
      totalAppointments: 0,
      completedAppointments: 0,
      noShowRate: 0,
      collectedPayments: 0,
      pendingPayments: 0,
      totalAppointmentsTrend: null,
      completedAppointmentsTrend: null,
      noShowRateTrend: null,
      collectedPaymentsTrend: null,
    },
    volume: [],
    specialties: [],
  };
}

/**
 * Hook for fetching staff report data (clinic-wide).
 * Staff users have read access to all appointments via GET /api/appointments/doctor.
 * Trends compare the selected period against the immediately preceding period
 * of equal length.
 */
export function useStaffReports(range: RangeOption) {
  const bounds = periodBounds(range);

  return useQuery({
    queryKey: staffReportsKeys.list(range),
    queryFn: async () => {
      if (!bounds) return emptyData();
      const { from, to, priorFrom, priorTo } = bounds;

      const [currentResponse, priorResponse] = await Promise.all([
        appointmentApi.getDoctorAppointments({
          dateFrom: from.toISOString(),
          dateTo: to.toISOString(),
          limit: 500,
        }),
        appointmentApi.getDoctorAppointments({
          dateFrom: priorFrom.toISOString(),
          dateTo: priorTo.toISOString(),
          limit: 500,
        }),
      ]);

      const current = currentResponse.data;
      const prior = priorResponse.data;

      return {
        stats: computeStats(current, prior, currentResponse.meta?.total ?? current.length),
        volume: computeVolume(current, from, to),
        specialties: computeSpecialties(current),
      };
    },
    enabled: !!bounds,
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
}
