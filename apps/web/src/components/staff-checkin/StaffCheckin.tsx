/***
 * Staff Checkin Component
 * Fetches today's appointments using TanStack Query for caching and
 * displays them in a table with check-in functionality.
 * ***/

'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { DataTable } from './DataTable';
import { cn } from '@/lib/utils';
import { appointmentApi } from '@/lib/api';
import { staffCheckinColumns } from './columns';
import { CheckInDialog } from './CheckInDialog';
import { toast } from '@/components/ui/toast';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

// Query keys for consistent caching
export const staffCheckinAppointmentKeys = {
  all: ['staff-checkin-appointments'] as const,
  today: () => [...staffCheckinAppointmentKeys.all, 'today'] as const,
};

// Status badge colors based on clinical precision palette
// Maps status strings to Tailwind classes using project's design tokens
const statusBadgeClasses = {
  waiting: 'bg-primary/10 text-primary',
  checkedIn: 'bg-secondary/10 text-secondary',
  inConsultation: 'bg-warning/10 text-warning',
  completed: 'bg-success/10 text-success',
  noShow: 'bg-destructive/10 text-destructive',
  default: 'bg-muted/10 text-muted-foreground',
};

export interface Appointment {
  id: string;
  patientName: string;
  doctor: string;
  time: string;
  status: string;
  payment: string;
}

// Backend response types for doctor appointments
interface DoctorAppointmentResponse {
  id: string;
  status: string;
  paymentStatus: string;
  patient: {
    firstName: string;
    lastName: string;
  };
  doctor: {
    firstName: string;
    lastName: string;
  };
  slot: {
    startTime: string;
  };
}

// Transform backend DoctorAppointmentResponse to frontend Appointment format
function transformToAppointment(ui: DoctorAppointmentResponse): Appointment {
  const patientName = `${ui.patient.firstName} ${ui.patient.lastName}`;
  const doctorName = `Dr. ${ui.doctor.firstName} ${ui.doctor.lastName}`;
  const time = new Date(ui.slot.startTime).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  // Normalize backend enum values to frontend display values
  const statusMap: Record<string, string> = {
    SCHEDULED: 'Waiting',
    CHECKED_IN: 'Checked In',
    IN_CONSULTATION: 'In Consultation',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
    NO_SHOW: 'No-show',
  };

  const paymentMap: Record<string, string> = {
    PENDING: 'Pending',
    PAID: 'Paid',
    PARTIAL: 'Partial',
    FAILED: 'Failed',
    REFUNDED: 'Refunded',
  };

  return {
    id: ui.id,
    patientName,
    doctor: doctorName,
    time,
    status: statusMap[ui.status] || ui.status,
    payment: paymentMap[ui.paymentStatus] || ui.paymentStatus,
  };
}

// Hook to fetch today's appointments using TanStack Query
// Includes automatic refetching and manual refresh capability
function useTodayAppointments() {
  const queryClient = useQueryClient();
  const [lastRefetch, setLastRefetch] = useState<Date | null>(null);

  // Calculate today's date boundaries in USER'S local timezone
  // This ensures "today" matches the user's calendar day, not server timezone
  const getTodayBoundaries = () => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
    return {
      dateFrom: todayStart.toISOString(),
      dateTo: todayEnd.toISOString(),
    };
  };

  const query = useQuery({
    queryKey: staffCheckinAppointmentKeys.today(),
    queryFn: async () => {
      const { dateFrom, dateTo } = getTodayBoundaries();
      const result = await appointmentApi.getDoctorAppointments({
        dateFrom,
        dateTo,
        limit: 100, // Fetch more appointments for check-in dashboard
      });
      // Debug: log raw response
      console.log('[StaffCheckin] Raw API response:', result);
      console.log('[StaffCheckin] Query boundaries:', { dateFrom, dateTo });
      // Transform each appointment to the UI format
      const transformed = result.data.map(transformToAppointment);
      console.log('[StaffCheckin] Transformed appointments:', transformed);
      return transformed;
    },
    staleTime: 30 * 1000, // 30 seconds - consider data stale after 30s for real-time check-in
    gcTime: 5 * 60 * 1000, // 5 minutes
    retry: 2,
    refetchOnWindowFocus: true, // Refetch when user returns to tab
    refetchInterval: 60 * 1000, // Auto-refetch every 60 seconds for live check-in dashboard
    refetchIntervalInBackground: false, // Don't refetch when tab is in background
  });

  // Manual refresh function
  const refresh = useCallback(() => {
    setLastRefetch(new Date());
    void queryClient.invalidateQueries({ queryKey: staffCheckinAppointmentKeys.today() });
  }, [queryClient]);

  return { ...query, refresh, lastRefetch };
}

export function StaffCheckin() {
  // Fetch today's appointments using TanStack Query (replaces useEffect)
  const { data, isLoading, isFetching, refresh, lastRefetch } = useTodayAppointments();
  const appointments = data ? data : [];
  const total = data ? data.length : 0;

  const queryClient = useQueryClient();

  // Track which appointments are currently being checked in (drives button loading/disabled state)
  const [checkingIn, setCheckingIn] = useState<Set<string>>(new Set());
  // Confirmation dialog state for the check-in flow
  const [checkInDialog, setCheckInDialog] = useState<{
    open: boolean;
    appointmentId: string | null;
  }>({ open: false, appointmentId: null });

  // Debug logging
  console.log('[StaffCheckin] Appointments:', appointments);
  console.log('[StaffCheckin] Total:', total);
  console.log('[StaffCheckin] isLoading:', isLoading, 'isFetching:', isFetching);

  // Check-in mutation
  const checkInMutation = useMutation({
    mutationFn: ({
      appointmentId,
      paymentStatus,
      notes,
    }: {
      appointmentId: string;
      paymentStatus: 'PENDING' | 'PAID';
      notes?: string;
    }) => appointmentApi.checkInPatient(appointmentId, notes, paymentStatus),
    onMutate: ({ appointmentId }) => {
      setCheckingIn((prev) => new Set([...prev, appointmentId]));
    },
    onSuccess: () => {
      // Invalidate and refetch appointments
      void queryClient.invalidateQueries({ queryKey: staffCheckinAppointmentKeys.today() });
      void toast.add({
        type: 'success',
        title: 'Check-in successful',
        description: 'Patient has been checked in successfully',
      });
    },
    onError: (error: Error) => {
      void toast.add({
        type: 'error',
        title: 'Check-in failed',
        description: error.message || 'Failed to check in patient',
      });
    },
    // Always remove the appointment from the checking-in set once the mutation settles
    onSettled: (_data, _error, { appointmentId }) => {
      setCheckingIn((prev) => {
        const next = new Set(prev);
        next.delete(appointmentId);
        return next;
      });
    },
  });

  // Handle check-in action from the table: open the confirmation dialog
  const handleCheckIn = useCallback((appointmentId: string) => {
    setCheckInDialog({ open: true, appointmentId });
  }, []);

  // Get badge classes for a given status
  const getStatusBadgeClass = (status: string) => {
    const lower = status.toLowerCase();
    return lower.includes('waiting') || lower.includes('pending')
      ? statusBadgeClasses.waiting
      : lower.includes('checked in') || lower.includes('checked-in') || lower.includes('checked_in')
        ? statusBadgeClasses.checkedIn
        : lower.includes('consultation')
          ? statusBadgeClasses.inConsultation
          : lower.includes('completed')
            ? statusBadgeClasses.completed
            : lower.includes('no-show') || lower.includes('cancelled')
              ? statusBadgeClasses.noShow
              : statusBadgeClasses.default;
  };

  // Stats for the metric cards
  const isCheckedIn = (status: string) => {
    const lower = status.toLowerCase();
    return lower === 'checked in' || lower === 'checked-in' || lower === 'checked_in';
  };

  const waitingCount = appointments.filter((a) => a.status === 'Waiting').length;
  const checkedInCount = appointments.filter((a) => isCheckedIn(a.status)).length;
  const pendingPaymentsCount = appointments.filter((a) => a.payment === 'Pending').length;

  return (
    <div className="mt-8 space-y-6">
      {/* Metrics Section */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="border-border bg-card elevation-1 rounded-2xl border p-5 shadow-sm">
          <h3 className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            Today's appointments
          </h3>
          <p className="text-3xl font-black tracking-tight">{total}</p>
        </div>
        <div className="border-border bg-card elevation-1 rounded-2xl border p-5 shadow-sm">
          <h3 className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            Waiting queue
          </h3>
          <p className="text-3xl font-black tracking-tight">{waitingCount}</p>
        </div>
        <div className="border-border bg-card elevation-1 rounded-2xl border p-5 shadow-sm">
          <h3 className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            Checked in
          </h3>
          <p className="text-3xl font-black tracking-tight">{checkedInCount}</p>
        </div>
        <div className="border-border bg-card elevation-1 rounded-2xl border p-5 shadow-sm">
          <h3 className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            Pending payments
          </h3>
          <p className="text-3xl font-black tracking-tight">
            {pendingPaymentsCount > 0 ? pendingPaymentsCount : '0'}
          </p>
        </div>
      </div>

      {/* Table Section */}
      <section className="border-border bg-card elevation-1 rounded-2xl border p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-bold">Appointments</h2>
              <p className="text-muted-foreground mt-1 text-xs">
                Search by appointment ID, patient name, or doctor name.
              </p>
            </div>
            <div className="flex items-center gap-2 sm:ml-4">
              {lastRefetch && (
                <span className="text-muted-foreground hidden text-xs sm:inline">
                  Last updated: {lastRefetch.toLocaleTimeString()}
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={refresh}
                disabled={isFetching}
                aria-label="Refresh appointments"
                className="gap-1"
              >
                <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} />
                <span className="hidden sm:inline">Refresh</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Loading skeleton */}
        {isLoading && (
          <div className="space-y-3" aria-busy="true" aria-label="Loading appointments">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="bg-muted/50 h-12 rounded-xl" />
              </div>
            ))}
          </div>
        )}

        {!isLoading && (
          <>
            <DataTable
              columns={staffCheckinColumns({ onCheckIn: handleCheckIn, checkingIn })}
              data={appointments}
              searchPlaceholder="Search appointments (ID, patient, doctor)..."
              searchKey="patientName"
              enableRowSelection
              enableColumnVisibility
              enableGlobalFilter
              showPageSizeSelector
              pageSizeOptions={[10, 25, 50, 100]}
              initialPageSize={10}
              emptyMessage="No appointments found"
              emptyDescription="No appointments match your search criteria."
              stickyHeader
              showRowNumbers
            />

            {/* Mobile Card View */}
            <div className="p-4 md:hidden">
              {appointments.length === 0 && (
                <div className="text-muted-foreground p-10 text-center text-sm">
                  <svg
                    className="text-primary/60 mx-auto size-6"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <p className="mt-2 font-semibold">No appointments found</p>
                </div>
              )}
              {appointments.map((a) => (
                <div
                  key={a.id}
                  className={cn(
                    'mb-2 flex items-center gap-3 rounded-xl border p-3',
                    getStatusBadgeClass(a.status)
                  )}
                >
                  <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-full text-xs font-black">
                    {a.id.substring(0, 2)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{a.patientName}</p>
                    <p className="text-muted-foreground text-xs">
                      {a.doctor} · {a.time}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        a.status === 'Waiting'
                          ? 'warning'
                          : isCheckedIn(a.status) || a.status === 'Completed'
                            ? 'success'
                            : 'default'
                      }
                      className="text-xs"
                    >
                      {a.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Waiting queue sidebar */}
      <section className="border-border bg-card elevation-1 rounded-2xl border p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Waiting queue</h2>
          <p className="text-muted-foreground mt-1 text-xs">
            Estimated order for patients ready to be seen.
          </p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {appointments
            .filter((a) => a.status === 'Waiting')
            .map((a) => (
              <div
                key={a.id}
                className={cn(
                  'flex items-center gap-3 rounded-xl border p-3',
                  // Apply status-based background tint
                  getStatusBadgeClass(a.status)
                )}
              >
                <span className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-full text-xs font-black">
                  {a.id.substring(0, 2)}
                </span>
                <div>
                  <p className="truncate text-xs font-bold">{a.patientName}</p>
                  <p className="text-muted-foreground text-xs">Estimated wait 5 min</p>
                </div>
              </div>
            ))}
          {appointments.filter((a) => a.status === 'Waiting').length === 0 && (
            <div className="text-muted-foreground py-8 text-center sm:col-span-3">
              <svg
                className="text-muted-foreground/50 mx-auto size-8"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
              <p className="mt-2 font-medium">No patients waiting</p>
              <p className="text-xs">All caught up!</p>
            </div>
          )}
        </div>
      </section>

      {/* Confirm patient check-in dialog */}
      {checkInDialog.open && checkInDialog.appointmentId && (
        <CheckInDialog
          open={checkInDialog.open}
          onOpenChange={(open: boolean) =>
            setCheckInDialog({ open, appointmentId: checkInDialog.appointmentId })
          }
          appointment={appointments.find((a) => a.id === checkInDialog.appointmentId)!}
          onConfirm={(appointmentId: string, paymentStatus: 'PENDING' | 'PAID', notes?: string) => {
            setCheckInDialog({ open: false, appointmentId: null });
            checkInMutation.mutate({ appointmentId, paymentStatus, notes });
          }}
          checkingIn={checkInMutation.isPending && checkingIn.has(checkInDialog.appointmentId!)}
        />
      )}
    </div>
  );
}
