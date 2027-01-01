'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ClipboardCheck, CreditCard, Stethoscope, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { CheckInDialog } from '@/components/staff-checkin/CheckInDialog';
import { appointmentApi } from '@/lib/api';
import {
  useStaffDashboard,
  staffScheduleKeys,
  type StaffDashboardMetrics,
  type StaffDashboardQueueItem,
} from '@/hooks/useStaffSchedule';

const statusTone: Record<string, string> = {
  Waiting: 'bg-[#fff3e7] text-[#b8782f]',
  'Checked In': 'bg-[#e9f8f3] text-[#258c70]',
  Confirmed: 'bg-[#edf3ff] text-primary',
  Completed: 'bg-secondary text-muted-foreground',
  'No-show': 'bg-[#fff0ef] text-[#b86f63]',
};

const actionRoutes: Record<string, string> = {
  'Book appointment': '/staff/booking',
  'Register patient': '/staff/patients',
  'Check in patient': '/staff/checkin',
  'Find doctor': '/staff/doctors',
  'Collect payment': '/staff/billing',
};

export function StaffDashboard() {
  const router = useRouter();

  const { metrics, queue, isLoading, isError, error, refetch } = useStaffDashboard();

  const handleAction = (label: string) => {
    const route = actionRoutes[label];
    if (route) {
      router.push(route);
    }
  };

  // Only appointments awaiting check-in are eligible (maps to backend SCHEDULED/CONFIRMED)
  const CHECKIN_ELIGIBLE_STATUSES = ['Confirmed'];
  const isCheckinEligible = (status: string) => CHECKIN_ELIGIBLE_STATUSES.includes(status);

  const queryClient = useQueryClient();

  // Track which appointments are currently being checked in (drives button loading/disabled state)
  const [checkingIn, setCheckingIn] = useState<Set<string>>(new Set());
  // Confirmation dialog state for the check-in flow
  const [checkInDialog, setCheckInDialog] = useState<{
    open: boolean;
    appointmentId: string | null;
  }>({ open: false, appointmentId: null });

  // Check-in mutation: PATCH /api/appointments/doctor/:id/check-in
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
      // Refresh dashboard data so the queue reflects the new check-in status
      void queryClient.invalidateQueries({ queryKey: staffScheduleKeys.all });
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

  // Open the check-in confirmation dialog for an eligible appointment
  const handleCheckIn = useCallback((appointmentId: string) => {
    setCheckInDialog({ open: true, appointmentId });
  }, []);

  // Confirm check-in from the dialog: fire the mutation and close the dialog
  const handleConfirmCheckIn = useCallback(
    (appointmentId: string, paymentStatus: 'PENDING' | 'PAID', notes?: string) => {
      setCheckInDialog({ open: false, appointmentId: null });
      checkInMutation.mutate({ appointmentId, paymentStatus, notes });
    },
    []
  );

  // Skeleton loading state
  if (isLoading) {
    return (
      <div className="mt-8 flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="border-border bg-card rounded-2xl border p-4 shadow-sm">
              <Skeleton className="mb-3 h-8 w-24 rounded-lg" />
              <Skeleton className="h-4 w-3/4 rounded" />
            </div>
          ))}
        </div>
        <section className="border-border bg-card rounded-2xl border shadow-sm">
          <div className="border-border flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <Skeleton className="h-5 w-48" />
              <Skeleton className="mt-1 h-3 w-64" />
            </div>
            <Skeleton className="h-10 w-36" />
          </div>
          <div className="p-6">
            <Skeleton className="mb-4 h-8 w-full max-w-md" />
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Error state
  if (isError) {
    return (
      <div className="mt-8 flex flex-col gap-5">
        <div className="border-border bg-card rounded-2xl border p-6 text-center shadow-sm">
          <p className="text-destructive mb-4">Failed to load dashboard data</p>
          <p className="text-muted-foreground mb-4 text-sm">
            {error?.message || 'Please try again later'}
          </p>
          <Button variant="outline" onClick={refetch}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  // Safe defaults for when data is undefined
  const safeMetrics: StaffDashboardMetrics = metrics ?? {
    todayAppointments: 0,
    checkedInPatients: 0,
    waitingPatients: 0,
    completedConsultations: 0,
    pendingPayments: '$0',
  };

  const safeQueue: StaffDashboardQueueItem[] = queue ?? [];

  // The appointment currently being checked in (for the confirmation dialog)
  const checkInAppointment = checkInDialog.appointmentId
    ? safeQueue.find((q) => q.id === checkInDialog.appointmentId)
    : undefined;

  return (
    <div className="mt-8 flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Metric
          label="Today's appointments"
          value={String(safeMetrics.todayAppointments)}
          tone="bg-[#edf3ff] text-primary"
        />
        <Metric
          label="Checked-in patients"
          value={String(safeMetrics.checkedInPatients)}
          tone="bg-[#e9f8f3] text-[#258c70]"
        />
        <Metric
          label="Waiting patients"
          value={String(safeMetrics.waitingPatients)}
          tone="bg-[#fff3e7] text-[#d68b42]"
        />
        <Metric
          label="Completed consultations"
          value={String(safeMetrics.completedConsultations)}
          tone="bg-[#f1edff] text-[#7864c8]"
        />
        <Metric
          label="Pending payments"
          value={safeMetrics.pendingPayments}
          tone="bg-[#fff0ef] text-[#c9776d]"
        />
      </div>
      <section className="border-border bg-card rounded-2xl border shadow-sm">
        <div className="border-border flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 className="font-bold">Today's appointment queue</h2>
            <p className="text-muted-foreground mt-1 text-xs">
              {safeQueue.length} appointments need attention today
            </p>
          </div>
          <Button onClick={() => handleAction('Book appointment')}>Book appointment</Button>
        </div>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/60 text-muted-foreground text-[10px] font-bold tracking-wider uppercase">
              <tr>
                <th className="px-6 py-3">Patient</th>
                <th className="px-6 py-3">Doctor</th>
                <th className="px-6 py-3">Time</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Payment</th>
                <th className="px-6 py-3">Check-in</th>
                <th className="px-6 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {safeQueue.map((row) => (
                <QueueRow
                  key={row.id}
                  row={row}
                  onAction={handleCheckIn}
                  disabled={!isCheckinEligible(row.status) || checkingIn.has(row.id)}
                />
              ))}
            </tbody>
          </table>
          {safeQueue.length === 0 && (
            <div className="text-muted-foreground p-6 text-center">
              No appointments scheduled for today.
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3 p-4 md:hidden">
          {safeQueue.map((row) => (
            <div key={row.id} className="border-border rounded-xl border p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="text-primary grid size-9 place-items-center rounded-full bg-[#d9e8ff] text-xs font-bold">
                    {row.initials}
                  </div>
                  <div>
                    <p className="text-sm font-bold">{row.patient}</p>
                    <p className="text-muted-foreground text-xs">{row.doctor}</p>
                  </div>
                </div>
                <span className="bg-secondary rounded-full px-2 py-1 text-[10px] font-bold">
                  {row.status}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <span className="bg-secondary rounded-lg p-2">
                  <b>Time</b>
                  <br />
                  {row.time}
                </span>
                <span className="bg-secondary rounded-lg p-2">
                  <b>Payment</b>
                  <br />
                  {row.payment}
                </span>
              </div>
              <Button
                variant="outline"
                className="mt-3 w-full"
                disabled={!isCheckinEligible(row.status) || checkingIn.has(row.id)}
                onClick={() => handleCheckIn(row.id)}
              >
                {row.status === 'Checked In' ? 'Open patient' : 'Check in patient'}
              </Button>
            </div>
          ))}
          {safeQueue.length === 0 && (
            <div className="text-muted-foreground p-6 text-center">
              No appointments scheduled for today.
            </div>
          )}
        </div>
      </section>
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-bold">Quick actions</h2>
            <p className="text-muted-foreground mt-1 text-xs">Common front-desk workflows</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Action label="Book appointment" icon={CalendarDays} onClick={handleAction} />
          <Action label="Register patient" icon={Users} onClick={handleAction} />
          <Action label="Check in patient" icon={ClipboardCheck} onClick={handleAction} />
          <Action label="Find doctor" icon={Stethoscope} onClick={handleAction} />
          <Action label="Collect payment" icon={CreditCard} onClick={handleAction} />
        </div>
      </section>

      {/* Confirm patient check-in dialog */}
      {checkInDialog.open && checkInAppointment && (
        <CheckInDialog
          open={checkInDialog.open}
          onOpenChange={(open) =>
            setCheckInDialog({ open, appointmentId: checkInDialog.appointmentId })
          }
          appointment={{
            id: checkInAppointment.id,
            patientName: checkInAppointment.patient,
            doctor: checkInAppointment.doctor,
            time: checkInAppointment.time,
            status: checkInAppointment.status,
            payment: checkInAppointment.payment,
          }}
          onConfirm={handleConfirmCheckIn}
          checkingIn={checkInMutation.isPending && checkingIn.has(checkInDialog.appointmentId!)}
        />
      )}
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="border-border bg-card rounded-2xl border p-4 shadow-sm">
      <div className={`mb-3 inline-flex rounded-lg px-2.5 py-1.5 text-lg font-black ${tone}`}>
        {value}
      </div>
      <p className="text-muted-foreground text-xs">{label}</p>
    </div>
  );
}

function QueueRow({
  row,
  onAction,
  disabled = false,
}: {
  row: StaffDashboardQueueItem;
  onAction: (appointmentId: string) => void;
  disabled?: boolean;
}) {
  return (
    <tr className="hover:bg-secondary/30">
      <td className="px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="text-primary grid size-8 place-items-center rounded-full bg-[#d9e8ff] text-[10px] font-bold">
            {row.initials}
          </div>
          <span className="font-bold">{row.patient}</span>
        </div>
      </td>
      <td className="text-muted-foreground px-6 py-4 text-xs">{row.doctor}</td>
      <td className="px-6 py-4 text-xs font-semibold">{row.time}</td>
      <td className="px-6 py-4">
        <Badge className={statusTone[row.status]}>{row.status}</Badge>
      </td>
      <td className="px-6 py-4 text-xs font-semibold">{row.payment}</td>
      <td className="text-muted-foreground px-6 py-4 text-xs">{row.checkIn}</td>
      <td className="px-6 py-4">
        <Button variant="outline" size="xs" disabled={disabled} onClick={() => onAction(row.id)}>
          {row.status === 'Checked In' ? 'Open' : 'Check in'}
        </Button>
      </td>
    </tr>
  );
}

function Action({
  label,
  icon: Icon,
  onClick,
}: {
  label: string;
  icon: typeof CalendarDays;
  onClick: (label: string) => void;
}) {
  return (
    <Button
      variant="outline"
      onClick={() => onClick(label)}
      className="flex items-center gap-3 rounded-xl p-4 text-left text-xs font-bold shadow-sm transition hover:-translate-y-0.5"
    >
      <Icon className="text-primary size-4" />
      {label}
    </Button>
  );
}
