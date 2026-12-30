'use client';

import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import {
  columnFilteringFeature,
  coreCellsFeature,
  coreColumnsFeature,
  coreHeadersFeature,
  coreRowModelsFeature,
  coreRowsFeature,
  coreTablesFeature,
  columnVisibilityFeature,
  createColumnHelper,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type ColumnFiltersState,
  type PaginationState,
  type SortingState,
} from '@tanstack/react-table';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  MoreHorizontal,
  Phone,
  Video,
} from 'lucide-react';
import type { DoctorAppointment, AppointmentTableProps } from './types';

// TanStack Table v9 feature registry. Core features are required for every
// table; rowPagination/rowSorting/columnFiltering enable the server-side
// pagination, sorting, and filtering APIs used below.
const features = tableFeatures({
  coreCellsFeature,
  coreColumnsFeature,
  coreHeadersFeature,
  coreRowModelsFeature,
  coreRowsFeature,
  coreTablesFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSortingFeature,
  columnFilteringFeature,
});

const columnHelper = createColumnHelper<typeof features, DoctorAppointment>();

function getStatusConfig(status: DoctorAppointment['status']) {
  switch (status) {
    case 'Confirmed':
      return { bg: 'bg-[#e9f8f3]', text: 'text-[#218765]', icon: Check };
    case 'Checked in':
      return { bg: 'bg-[#eaf1ff]', text: 'text-primary', icon: Clock3 };
    case 'Completed':
      return { bg: 'bg-[#eaf1ff]', text: 'text-primary', icon: Check };
    case 'Cancelled':
      return { bg: 'bg-[#fff2ef]', text: 'text-[#b86f63]', icon: Clock3 };
    case 'No-show':
      return { bg: 'bg-[#fff2ef]', text: 'text-[#b86f63]', icon: Clock3 };
    default:
      return { bg: 'bg-secondary', text: 'text-muted-foreground', icon: Clock3 };
  }
}

function getConsultationIcon(type: DoctorAppointment['consultationType']) {
  switch (type) {
    case 'VIDEO':
      return Video;
    case 'PHONE':
      return Phone;
    default:
      return CalendarDays;
  }
}

export function AppointmentTable({
  appointments,
  pageCount,
  total,
  pageIndex,
  pageSize,
  sorting,
  columnFilters,
  onPageChange,
  onPageSizeChange,
  onSortingChange,
  onColumnFiltersChange,
  onView,
  onStartConsultation,
  onReschedule,
  className,
}: AppointmentTableProps) {
  const columns = useMemo(
    () => [
      columnHelper.accessor('patient', {
        header: 'Patient',
        cell: (info) => {
          const appointment = info.row.original;
          return (
            <div className="flex items-center gap-3">
              <div className="text-primary grid size-9 place-items-center rounded-full bg-[#dce8ff] text-xs font-bold">
                {appointment.initials}
              </div>
              <div>
                <p className="text-sm font-bold">{appointment.patient}</p>
                <p className="text-muted-foreground text-[11px]">{appointment.specialty} patient</p>
              </div>
            </div>
          );
        },
      }),
      columnHelper.accessor('date', {
        header: 'Date',
        enableSorting: true,
        cell: (info) => <p className="text-sm font-bold">{info.row.original.date}</p>,
      }),
      columnHelper.accessor('time', {
        header: 'Time',
        cell: (info) => {
          const appointment = info.row.original;
          const Icon = getConsultationIcon(appointment.consultationType);
          return (
            <div className="flex items-center gap-1">
              <CalendarDays className="text-primary size-3" aria-hidden="true" />
              <Icon className="text-muted-foreground size-3" aria-hidden="true" />
              <p className="text-primary text-xs">{appointment.time}</p>
              <span className="text-muted-foreground ml-1 text-[10px] capitalize">
                {appointment.consultationType.toLowerCase().replace('_', ' ')}
              </span>
            </div>
          );
        },
      }),
      columnHelper.accessor('symptoms', {
        header: 'Symptoms',
        cell: (info) => (
          <p className="text-muted-foreground max-w-[220px] text-xs">
            {info.row.original.symptoms}
          </p>
        ),
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        enableSorting: true,
        cell: (info) => {
          const config = getStatusConfig(info.row.original.status);
          const StatusIcon = config.icon;
          return (
            <span className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold">
              <StatusIcon className="inline size-3" aria-hidden="true" />
              {info.row.original.status}
            </span>
          );
        },
      }),
      columnHelper.accessor('payment', {
        header: 'Payment',
        enableSorting: true,
        cell: (info) => <p className="text-xs font-bold">{info.row.original.payment}</p>,
      }),
      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        cell: (info) => {
          const appointment = info.row.original;
          return (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onView(appointment)}
                className="border-border hover:bg-secondary rounded-lg border px-2.5 py-1.5 text-[10px] font-bold"
              >
                View
              </button>
              <button
                onClick={() => onStartConsultation(appointment)}
                disabled={appointment.status === 'Completed' || appointment.status === 'Cancelled'}
                className={cn(
                  'rounded-lg px-2.5 py-1.5 text-[10px] font-bold',
                  appointment.status === 'Completed' || appointment.status === 'Cancelled'
                    ? 'bg-muted text-muted-foreground cursor-not-allowed'
                    : 'bg-primary text-primary-foreground hover:bg-primary/90'
                )}
              >
                Start
              </button>
              <button
                onClick={() => onReschedule(appointment)}
                aria-label={`More actions for ${appointment.patient}`}
                className="hover:bg-secondary rounded-lg p-1.5"
              >
                <MoreHorizontal className="size-4" />
              </button>
            </div>
          );
        },
      }),
    ],
    [onView, onStartConsultation, onReschedule]
  );

  const table = useTable<typeof features, DoctorAppointment>({
    features,
    columns: columns as unknown as ColumnDef<typeof features, DoctorAppointment, unknown>[],
    data: appointments,
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    pageCount,
    state: {
      pagination: { pageIndex, pageSize },
      sorting,
      columnFilters,
    },
    onPaginationChange: (updater) => {
      const next: PaginationState =
        typeof updater === 'function' ? updater({ pageIndex, pageSize }) : updater;
      onPageChange(next.pageIndex);
      if (next.pageSize !== pageSize) {
        onPageSizeChange(next.pageSize);
      }
    },
    onSortingChange: (updater) => {
      const next: SortingState = typeof updater === 'function' ? updater(sorting) : updater;
      onSortingChange(next);
    },
    onColumnFiltersChange: (updater) => {
      const next: ColumnFiltersState =
        typeof updater === 'function' ? updater(columnFilters) : updater;
      onColumnFiltersChange(next);
    },
  });

  const from = pageIndex * pageSize + 1;
  const to = Math.min(from + pageSize - 1, total);
  const hasPages = pageCount > 0;

  const columnStatus = columnFilters.find((f) => f.id === 'status')?.value as string | undefined;

  return (
    <div
      className={cn(
        'border-border bg-card overflow-hidden rounded-2xl border shadow-sm',
        className
      )}
    >
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[850px] text-left">
          <thead className="border-border bg-secondary/60 text-muted-foreground border-b text-[10px] tracking-wider uppercase">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  if (header.isPlaceholder) return null;
                  const column = header.column;
                  const isSorted = column.getIsSorted();
                  return (
                    <th key={header.id} className="px-5 py-4 font-bold" colSpan={header.colSpan}>
                      <div
                        className="flex cursor-pointer items-center gap-1.5 select-none"
                        onClick={() => column.toggleSorting()}
                        title={column.columnDef.enableSorting ? 'Sort' : undefined}
                      >
                        <table.FlexRender header={header} />
                        {isSorted === 'asc' ? (
                          <ChevronUp className="text-muted-foreground size-3" aria-hidden="true" />
                        ) : null}
                        {isSorted === 'desc' ? (
                          <ChevronDown
                            className="text-muted-foreground size-3"
                            aria-hidden="true"
                          />
                        ) : null}
                      </div>
                      {column.id === 'status' && (
                        <select
                          value={columnStatus === undefined ? 'All' : columnStatus}
                          onChange={(e) => {
                            e.stopPropagation();
                            const value = e.target.value as string;
                            const existing = columnFilters.findIndex((f) => f.id === 'status');
                            let nextFilters: ColumnFiltersState;
                            if (value === 'All') {
                              nextFilters =
                                existing === -1
                                  ? columnFilters
                                  : columnFilters.filter((f) => f.id !== 'status');
                            } else if (existing === -1) {
                              nextFilters = [...columnFilters, { id: 'status', value }];
                            } else {
                              nextFilters = columnFilters.map((f, i) =>
                                i === existing ? { id: 'status', value } : f
                              );
                            }
                            onColumnFiltersChange(nextFilters);
                          }}
                          className="border-border bg-background focus:border-primary rounded-lg border px-1.5 py-1 text-[10px] outline-none"
                          aria-label="Filter by status"
                        >
                          <option value="All">All statuses</option>
                          <option value="Confirmed">Confirmed</option>
                          <option value="Completed">Completed</option>
                          <option value="Cancelled">Cancelled</option>
                          <option value="No-show">No-show</option>
                        </select>
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => {
              const appointment = row.original;
              return (
                <tr
                  key={row.id}
                  className="border-border hover:bg-secondary/30 border-b transition-colors last:border-0"
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-5 py-4">
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onView(appointment)}
                        className="border-border hover:bg-secondary rounded-lg border px-2.5 py-1.5 text-[10px] font-bold"
                      >
                        View
                      </button>
                      <button
                        onClick={() => onStartConsultation(appointment)}
                        disabled={
                          appointment.status === 'Completed' || appointment.status === 'Cancelled'
                        }
                        className={cn(
                          'rounded-lg px-2.5 py-1.5 text-[10px] font-bold',
                          appointment.status === 'Completed' || appointment.status === 'Cancelled'
                            ? 'bg-muted text-muted-foreground cursor-not-allowed'
                            : 'bg-primary text-primary-foreground hover:bg-primary/90'
                        )}
                      >
                        Start
                      </button>
                      <button
                        onClick={() => onReschedule(appointment)}
                        aria-label={`More actions for ${appointment.patient}`}
                        className="hover:bg-secondary rounded-lg p-1.5"
                      >
                        <MoreHorizontal className="size-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination (server-side) */}
      <div className="border-border bg-muted/50 flex flex-col gap-3 border-t px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-muted-foreground text-xs">
          {total === 0 ? (
            'No appointments'
          ) : (
            <>
              Showing <span className="font-bold">{from}</span>
              {' to '}
              <span className="font-bold">{to}</span>
              {' of '}
              <span className="font-bold">{total}</span> appointments
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            disabled={!hasPages || pageIndex === 0}
            onClick={() => onPageChange(pageIndex - 1)}
            className="border-border rounded-lg border px-3 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
          >
            Prev
          </button>
          <span className="text-muted-foreground text-xs">
            Page {hasPages ? pageIndex + 1 : 0} of {pageCount}
          </span>
          <button
            disabled={!hasPages || pageIndex >= pageCount - 1}
            onClick={() => onPageChange(pageIndex + 1)}
            className="border-border rounded-lg border px-3 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
          </button>
          <span className="text-muted-foreground text-xs">Rows per page</span>
          <select
            value={pageSize}
            onChange={(e) => {
              const size = Number(e.target.value);
              onPageSizeChange(size);
              onPageChange(0);
            }}
            className="border-border bg-background focus:border-primary rounded-lg border px-1.5 py-1 text-[10px] outline-none"
          >
            {[10, 20, 50].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mobile Card View */}
      <div className="grid gap-3 p-4 md:hidden">
        {appointments.map((appointment) => (
          <article key={appointment.id} className="border-border rounded-xl border p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="text-primary grid size-9 place-items-center rounded-full bg-[#dce8ff] text-xs font-bold">
                  {appointment.initials}
                </div>
                <div>
                  <p className="text-sm font-bold">{appointment.patient}</p>
                  <p className="text-primary text-xs">{appointment.time}</p>
                </div>
              </div>
              {(() => {
                const config = getStatusConfig(appointment.status);
                const StatusIcon = config.icon;
                return (
                  <span
                    className={cn(
                      'rounded-full px-2 py-1 text-[10px] font-bold',
                      config.bg,
                      config.text
                    )}
                  >
                    <StatusIcon className="mr-1 inline size-3" aria-hidden="true" />
                    {appointment.status}
                  </span>
                );
              })()}
            </div>
            <p className="text-muted-foreground mt-3 text-xs">{appointment.symptoms}</p>
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => onView(appointment)}
                className="border-border flex-1 rounded-lg border py-2 text-xs font-bold"
              >
                View
              </button>
              <button
                onClick={() => onStartConsultation(appointment)}
                disabled={appointment.status === 'Completed' || appointment.status === 'Cancelled'}
                className={cn(
                  'flex-1 rounded-lg py-2 text-xs font-bold',
                  appointment.status === 'Completed' || appointment.status === 'Cancelled'
                    ? 'bg-muted text-muted-foreground cursor-not-allowed'
                    : 'bg-primary text-primary-foreground'
                )}
              >
                Start consultation
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
