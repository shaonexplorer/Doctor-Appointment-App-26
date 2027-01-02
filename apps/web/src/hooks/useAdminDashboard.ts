'use client';

/**
 * TanStack Query hook for the Admin Dashboard overview.
 *
 * There is no dedicated admin stats endpoint, so the dashboard metrics are
 * composed from existing APIs in a single cached query:
 * - userApi.listUsers({ userType })            -> role counts via meta.total
 * - userApi.listUsers({ limit: 1000 })         -> user growth time series
 * - appointmentApi.listAppointments(...)       -> today's count, status mix,
 *                                                 specialties, completion rate,
 *                                                 monthly revenue, utilization
 *
 * Follows the same conventions as hooks/useDoctorDashboard.ts and hooks/useAppointments.ts.
 */

import { useQuery } from '@tanstack/react-query';
import { userApi, appointmentApi, type UserListItem, type AppointmentResponse } from '@/lib/api';

// ---------------------------------------------------------------------------
// Query keys
// ---------------------------------------------------------------------------

export const adminDashboardKeys = {
  all: ['adminDashboard'] as const,
  data: () => [...adminDashboardKeys.all, 'data'] as const,
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AdminDashboardStats {
  totalUsers: number;
  activeDoctors: number;
  registeredPatients: number;
  todaysAppointments: number;
  monthlyRevenue: number;
  completionRate: number;
}

export interface AdminDashboardTrends {
  totalUsers: string;
  activeDoctors: string;
  registeredPatients: string;
  todaysAppointments: string;
  monthlyRevenue: string;
  completionRate: string;
}

export interface StatusChartItem {
  name: string;
  value: number;
  color: string;
}

export interface SpecialtyChartItem {
  name: string;
  value: number;
}

export interface RevenueChartItem {
  name: string;
  revenue: number;
}

export interface UtilizationChartItem {
  name: string;
  value: number;
}

export interface AdminDashboardData {
  stats: AdminDashboardStats;
  trends: AdminDashboardTrends;
  growth: Array<{ name: string; users: number }>;
  status: StatusChartItem[];
  specialties: SpecialtyChartItem[];
  revenue: RevenueChartItem[];
  utilization: UtilizationChartItem[];
  recentActivity: string[];
  operationalAlerts: string[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STATUS_LABELS: Record<string, string> = {
  SCHEDULED: 'Scheduled',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
  CHECKED_IN: 'Checked In',
};

const STATUS_COLORS: Record<string, string> = {
  SCHEDULED: 'var(--primary)',
  COMPLETED: 'var(--secondary)',
  CANCELLED: 'var(--destructive)',
  NO_SHOW: 'var(--tertiary)',
  CHECKED_IN: 'var(--primary)',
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

/**
 * Label + UTC key for each of the last `monthsBack` months (current month first).
 */
function getMonthLabels(monthsBack: number) {
  const now = new Date();
  const result: Array<{ key: string; label: string; start: Date }> = [];
  for (let i = monthsBack; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth() - i, 1));
    result.push({
      key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      label: `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
      start: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)),
    });
  }
  return result;
}

function getMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Rounded percent change from `previous` to `current`.
 */
function formatPctChange(current: number, previous: number): string {
  if (previous === 0) {
    return current > 0 ? `+${current} vs last period` : '—';
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct >= 0 ? '+' : ''}${pct}% vs last period`;
}

/**
 * Format a raw count change from `previous` to `current`.
 */
function formatCountChange(current: number, previous: number): string {
  const delta = current - previous;
  return delta >= 0 ? `+${delta} vs last month` : `${delta} vs last month`;
}

/**
 * Aggregate appointments by month (last `monthsBack` months): counts and
 * paid revenue (sum of doctor fee where paymentStatus === PAID).
 */
function aggregateAppointmentsByMonth(appointments: AppointmentResponse[], monthsBack: number) {
  const months = getMonthLabels(monthsBack);
  const byMonth = new Map(
    months.map((m) => [m.key, { appointments: 0, completed: 0, revenue: 0 }])
  );
  const cutoff = months[0].start;

  for (const a of appointments) {
    const d = new Date(a.slot.startTime);
    if (d < cutoff) continue;
    const key = getMonthKey(d);
    if (!byMonth.has(key)) continue;
    const bucket = byMonth.get(key)!;
    bucket.appointments += 1;
    if (a.status === 'COMPLETED') bucket.completed += 1;
    if (a.paymentStatus === 'PAID') bucket.revenue += a.doctorProfile?.fee ?? 0;
  }

  return months.map((m) => {
    const b = byMonth.get(m.key)!;
    return {
      name: m.label,
      appointments: b.appointments,
      completed: b.completed,
      revenue: b.revenue / 1000, // in thousands, matching the chart convention
      completionRate: b.appointments > 0 ? Math.round((b.completed / b.appointments) * 100) : 0,
    };
  });
}

/**
 * Count users created in each of the last `monthsBack` months, optionally
 * filtered by role.
 */
function aggregateUsersByMonth(users: UserListItem[], monthsBack: number, userType?: string) {
  const months = getMonthLabels(monthsBack);
  const counts = new Map(months.map((m) => [m.key, 0]));
  const cutoff = months[0].start;

  for (const user of users) {
    if (userType && user.userType !== userType) continue;
    const d = new Date(user.createdAt);
    if (d < cutoff) continue;
    const count = counts.get(getMonthKey(d));
    if (count !== undefined) counts.set(getMonthKey(d), count + 1);
  }

  return months.map((m) => ({ name: m.label, users: counts.get(m.key) ?? 0 }));
}

/**
 * Status distribution across appointments.
 */
function buildStatusChart(appointments: AppointmentResponse[]): StatusChartItem[] {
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

/**
 * Appointment volume by doctor specialty.
 */
function buildSpecialtyChart(appointments: AppointmentResponse[]): SpecialtyChartItem[] {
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

/**
 * Doctor utilization by specialty: share of booked (SCHEDULED/COMPLETED)
 * appointments within each specialty.
 */
function buildUtilizationChart(appointments: AppointmentResponse[]): UtilizationChartItem[] {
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

/**
 * Recent activity feed strings built from the most recent appointments.
 */
function buildRecentActivity(appointments: AppointmentResponse[]): string[] {
  const sorted = [...appointments].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return sorted.slice(0, 8).map((a) => {
    const patient = `${a.patient.firstName} ${a.patient.lastName}`;
    const doctor = `Dr. ${a.doctor.firstName} ${a.doctor.lastName}`;
    const specialty = a.doctorProfile?.specialty ?? 'General Medicine';
    const label = STATUS_LABELS[a.status] ?? a.status;
    return `${label}: ${patient} with ${doctor} (${specialty})`;
  });
}

/**
 * Operational alert strings derived from real appointment/payment state.
 */
function buildOperationalAlerts(
  appointments: AppointmentResponse[],
  todaysAppointments: number
): string[] {
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];

  const pendingPayments = appointments.filter((a) => a.paymentStatus === 'PENDING').length;
  const cancellationsToday = appointments.filter((a) => {
    return (
      a.status === 'CANCELLED' &&
      new Date(a.slot.startTime).toISOString().split('T')[0] === todayStr
    );
  }).length;
  const noShowsToday = appointments.filter((a) => {
    return (
      a.status === 'NO_SHOW' && new Date(a.slot.startTime).toISOString().split('T')[0] === todayStr
    );
  }).length;

  const alerts: string[] = [];
  if (pendingPayments > 0) alerts.push(`${pendingPayments} pending payment reviews`);
  if (cancellationsToday > 0) alerts.push(`${cancellationsToday} cancellations today`);
  if (noShowsToday > 0) alerts.push(`${noShowsToday} no-shows today`);
  if (todaysAppointments > 0) alerts.push(`${todaysAppointments} appointments scheduled today`);
  if (alerts.length === 0) alerts.push('All systems operational');

  return alerts.slice(0, 7);
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAdminDashboard() {
  return useQuery({
    queryKey: adminDashboardKeys.data(),
    queryFn: async (): Promise<AdminDashboardData> => {
      const now = new Date();

      // Today's window (ISO strings for the backend date filters)
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();

      // Yesterday's window (for the today's-appointments trend)
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStart = new Date(
        yesterday.getFullYear(),
        yesterday.getMonth(),
        yesterday.getDate()
      ).toISOString();
      const yesterdayEnd = new Date(
        yesterday.getFullYear(),
        yesterday.getMonth(),
        yesterday.getDate() + 1
      ).toISOString();

      // Fetch everything in parallel
      const [
        totalUsersRes,
        doctorsRes,
        patientsRes,
        growthUsersRes,
        todaysAppointmentsRes,
        yesterdaysAppointmentsRes,
        appointmentsRes,
      ] = await Promise.all([
        userApi.listUsers({ limit: 1 }),
        userApi.listUsers({ userType: 'DOCTOR', limit: 1 }),
        userApi.listUsers({ userType: 'PATIENT', limit: 1 }),
        userApi.listUsers({ limit: 1000 }),
        appointmentApi.listAppointments({
          dateFrom: todayStart,
          dateTo: todayEnd,
          limit: 1,
        }),
        appointmentApi.listAppointments({
          dateFrom: yesterdayStart,
          dateTo: yesterdayEnd,
          limit: 1,
        }),
        appointmentApi.listAppointments({ limit: 1000 }),
      ]);

      const totalUsers = totalUsersRes.meta?.total ?? 0;
      const activeDoctors = doctorsRes.meta?.total ?? 0;
      const registeredPatients = patientsRes.meta?.total ?? 0;
      const todaysAppointments = todaysAppointmentsRes.meta?.total ?? 0;
      const yesterdaysAppointments = yesterdaysAppointmentsRes.meta?.total ?? 0;

      const appointments: AppointmentResponse[] = appointmentsRes.data ?? [];
      const growthUsers: UserListItem[] = growthUsersRes.data ?? [];

      // Monthly aggregates (last 6 months)
      const monthly = aggregateAppointmentsByMonth(appointments, 5);
      const currentMonth = monthly[0];
      const previousMonth = monthly[1] ?? {
        appointments: 0,
        completed: 0,
        revenue: 0,
        completionRate: 0,
      };

      const monthlyRevenue = currentMonth.revenue * 1000; // back to raw dollars for the stat card
      const completionRate =
        currentMonth.appointments > 0
          ? Math.round((currentMonth.completed / currentMonth.appointments) * 100)
          : 0;

      // User growth per role over the last 6 months (for trends)
      const userGrowth = aggregateUsersByMonth(growthUsers, 5);
      const currentUsers = userGrowth[0]?.users ?? 0;
      const previousUsers = userGrowth[1]?.users ?? 0;

      const doctorGrowth = aggregateUsersByMonth(growthUsers, 5, 'DOCTOR');
      const patientGrowth = aggregateUsersByMonth(growthUsers, 5, 'PATIENT');
      const currentDoctorsAdded = doctorGrowth[0]?.users ?? 0;
      const previousDoctorsAdded = doctorGrowth[1]?.users ?? 0;
      const currentPatientsAdded = patientGrowth[0]?.users ?? 0;
      const previousPatientsAdded = patientGrowth[1]?.users ?? 0;

      const stats: AdminDashboardStats = {
        totalUsers,
        activeDoctors,
        registeredPatients,
        todaysAppointments,
        monthlyRevenue,
        completionRate,
      };

      const trends: AdminDashboardTrends = {
        totalUsers: formatCountChange(currentUsers, previousUsers),
        activeDoctors: formatCountChange(currentDoctorsAdded, previousDoctorsAdded),
        registeredPatients: formatCountChange(currentPatientsAdded, previousPatientsAdded),
        todaysAppointments: formatCountChange(todaysAppointments, yesterdaysAppointments),
        monthlyRevenue: formatPctChange(currentMonth.revenue, previousMonth.revenue),
        completionRate: formatPctChange(completionRate, previousMonth.completionRate),
      };

      return {
        stats,
        trends,
        growth: userGrowth,
        status: buildStatusChart(appointments),
        specialties: buildSpecialtyChart(appointments),
        revenue: monthly.map((m) => ({ name: m.name, revenue: m.revenue })),
        utilization: buildUtilizationChart(appointments),
        recentActivity: buildRecentActivity(appointments),
        operationalAlerts: buildOperationalAlerts(appointments, todaysAppointments),
      };
    },
    staleTime: 60 * 1000, // 1 minute
    gcTime: 5 * 60 * 1000, // 5 minutes
    retry: 1,
    refetchOnWindowFocus: false,
  });
}
