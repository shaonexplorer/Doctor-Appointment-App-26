import { createColumnHelper } from '@tanstack/react-table';
import type { DataTableFeatures } from './data-table-features';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckCheck, Loader2 } from 'lucide-react';
import type { Appointment } from './StaffCheckin';

const columnHelper = createColumnHelper<DataTableFeatures, Record<string, unknown>>();

// Status badge variant mapping for clinical precision palette
// Handles normalized frontend display values (from transformToAppointment)
const getStatusVariant = (
  status: string
): 'default' | 'success' | 'warning' | 'destructive' | 'secondary' => {
  switch (status) {
    case 'Waiting':
      return 'warning';
    case 'Checked In':
    case 'Completed':
      return 'success';
    case 'In Consultation':
      return 'default';
    case 'No-show':
    case 'Cancelled':
      return 'destructive';
    default:
      return 'default';
  }
};

// Payment status badge variant mapping
// Handles normalized frontend display values (from transformToAppointment)
const getPaymentVariant = (
  status: string
): 'default' | 'success' | 'warning' | 'destructive' | 'secondary' => {
  switch (status) {
    case 'Paid':
      return 'success';
    case 'Pending':
      return 'warning';
    case 'Refunded':
    case 'Failed':
      return 'destructive';
    case 'Partial':
      return 'default';
    default:
      return 'default';
  }
};

// Helper to get initials from name
const getInitials = (name: string): string => {
  return name
    ?.split(' ')
    .map((part: string) => part[0])
    .join('')
    .toUpperCase();
};

// Column helper specifically typed for Appointment data
const appointmentColumnHelper = createColumnHelper<DataTableFeatures, Appointment>();

export const columns = columnHelper.columns([
  columnHelper.accessor('id', {
    header: 'Appointment ID',
    cell: ({ getValue }) => {
      const value = getValue() as string;
      return (
        <span className="text-foreground font-mono text-sm font-medium tabular-nums">{value}</span>
      );
    },
  }),
  columnHelper.accessor('patientName', {
    header: 'Patient',
    cell: ({ getValue }) => {
      const value = getValue() as string;
      return (
        <div className="flex items-center gap-2">
          <div className="bg-primary/10 text-primary grid size-8 place-items-center rounded-full text-xs font-semibold">
            {getInitials(value)}
          </div>
          <span className="text-sm font-medium">{value}</span>
        </div>
      );
    },
  }),
  columnHelper.accessor('doctor', {
    header: 'Doctor',
    cell: ({ getValue }) => {
      const value = getValue() as string;
      const name = value.replace('Dr. ', '');
      return (
        <div className="flex items-center gap-2">
          <div className="bg-secondary/10 text-secondary grid size-8 place-items-center rounded-full text-xs font-semibold">
            {getInitials(name)}
          </div>
          <span className="text-foreground text-sm">{value}</span>
        </div>
      );
    },
  }),
  columnHelper.accessor('time', {
    header: 'Time',
    cell: ({ getValue }) => {
      const value = getValue() as string;
      return (
        <span className="text-foreground font-mono text-sm font-medium tabular-nums">{value}</span>
      );
    },
  }),
  columnHelper.accessor('status', {
    header: 'Status',
    cell: ({ getValue }) => {
      const status = getValue() as string;
      const variant = getStatusVariant(status);
      return (
        <Badge variant={variant} className="px-2.5 py-1 text-xs font-medium">
          {status}
        </Badge>
      );
    },
    filterFn: 'includesString',
  }),
  columnHelper.accessor('payment', {
    header: 'Payment',
    cell: ({ getValue }) => {
      const payment = getValue() as string;
      const variant = getPaymentVariant(payment);
      return (
        <Badge variant={variant} className="px-2.5 py-1 text-xs font-medium">
          {payment}
        </Badge>
      );
    },
    filterFn: 'includesString',
  }),
]);

// Statuses that are eligible for patient check-in.
// Backend only allows check-in for SCHEDULED status, which maps to 'Waiting' in frontend.
const CHECKIN_ELIGIBLE_STATUSES = ['Waiting'];

function isCheckinEligible(status: string): boolean {
  return CHECKIN_ELIGIBLE_STATUSES.includes(status);
}

// Options for the staff check-in action column
export interface StaffCheckinColumnOptions {
  /** Callback fired when a check-in is confirmed for an appointment */
  onCheckIn: (appointmentId: string) => void;
  /** Appointment IDs currently being checked in (drives loading/disabled state) */
  checkingIn: Set<string>;
}

// Staff check-in specific columns with proper Appointment typing
export function staffCheckinColumns({ onCheckIn, checkingIn }: StaffCheckinColumnOptions) {
  return appointmentColumnHelper.columns([
    appointmentColumnHelper.accessor('id', {
      header: 'Appointment ID',
      cell: ({ getValue }) => (
        <span className="text-foreground font-mono text-sm font-medium tabular-nums">
          {getValue()}
        </span>
      ),
    }),
    appointmentColumnHelper.accessor('patientName', {
      header: 'Patient',
      cell: ({ getValue }) => (
        <div className="flex items-center gap-2">
          <div className="bg-primary/10 text-primary grid size-8 place-items-center rounded-full text-xs font-semibold">
            {getInitials(getValue())}
          </div>
          <span className="text-sm font-medium">{getValue()}</span>
        </div>
      ),
    }),
    appointmentColumnHelper.accessor('doctor', {
      header: 'Doctor',
      cell: ({ getValue }) => {
        const name = getValue().replace('Dr. ', '');
        return (
          <div className="flex items-center gap-2">
            <div className="bg-secondary/10 text-secondary grid size-8 place-items-center rounded-full text-xs font-semibold">
              {getInitials(name)}
            </div>
            <span className="text-foreground text-sm">{getValue()}</span>
          </div>
        );
      },
    }),
    appointmentColumnHelper.accessor('time', {
      header: 'Time',
      cell: ({ getValue }) => (
        <span className="text-foreground font-mono text-sm font-medium tabular-nums">
          {getValue()}
        </span>
      ),
    }),
    appointmentColumnHelper.accessor('status', {
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue();
        const variant = getStatusVariant(status);
        return (
          <Badge variant={variant} className="px-2.5 py-1 text-xs font-medium">
            {status}
          </Badge>
        );
      },
      filterFn: 'includesString',
    }),
    appointmentColumnHelper.accessor('payment', {
      header: 'Payment',
      cell: ({ getValue }) => {
        const payment = getValue();
        const variant = getPaymentVariant(payment);
        return (
          <Badge variant={variant} className="px-2.5 py-1 text-xs font-medium">
            {payment}
          </Badge>
        );
      },
      filterFn: 'includesString',
    }),
    // Action column with Check In button
    appointmentColumnHelper.display({
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => {
        const appointment = row.original;
        const eligible = isCheckinEligible(appointment.status);
        const isCheckingIn = checkingIn.has(appointment.id);
        const disabled = !eligible || isCheckingIn;

        // Not eligible for check-in (already completed, cancelled, no-show, etc.)
        if (!eligible) {
          return (
            <Button
              variant="outline"
              size="sm"
              disabled
              className="pointer-events-none gap-1.5 opacity-50"
              aria-label={`Check in not available for ${appointment.patientName} (status: ${appointment.status})`}
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Check In
            </Button>
          );
        }

        return (
          <Button
            variant="default"
            size="sm"
            className="gap-1.5"
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              onCheckIn(appointment.id);
            }}
            aria-label={`Check in ${appointment.patientName}`}
          >
            {isCheckingIn ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Checking in…
              </>
            ) : (
              <>
                <CheckCheck className="size-3.5" aria-hidden="true" />
                Check In
              </>
            )}
          </Button>
        );
      },
    }),
  ]);
}
