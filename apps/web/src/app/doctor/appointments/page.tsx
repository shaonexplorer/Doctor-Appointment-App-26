'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { UserType } from '@doctor-appointment-app/shared';
import { CalendarDays, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { ColumnFiltersState, SortingState } from '@tanstack/react-table';
import {
  AppointmentTabs,
  AppointmentTable,
  AppointmentDrawer,
  CancelDialog,
  RescheduleDialog,
  EmptyState,
  SearchFilter,
  Notice,
} from '@/components/doctor-appointments';
import type { DoctorAppointment } from '@/components/doctor-appointments';
import { DoctorPortalShell } from '@/components/doctor-portal';
import {
  useDoctorAppointments,
  useCancelAppointmentAsDoctor,
  useRescheduleAppointmentAsDoctor,
  getAppointmentTabByDate,
  type DoctorAppointmentUI,
} from '@/hooks/useDoctorAppointments';
import { useAvailableSlotsForReschedule } from '@/hooks/useSchedule';

type AppointmentTab = 'Today' | 'Upcoming' | 'Completed' | 'Cancelled' | 'No-show';

// Maps the UI tabs/filters to the backend appointment status enum values
const TAB_STATUS: Record<AppointmentTab, string | string[] | undefined> = {
  Today: undefined, // combined with dateRange: 'today'
  Upcoming: ['SCHEDULED', 'CONFIRMED'],
  Completed: 'COMPLETED',
  Cancelled: 'CANCELLED',
  'No-show': 'NO_SHOW',
};

const STATUS_FILTER_MAP: Record<string, string | string[] | undefined> = {
  All: undefined,
  Confirmed: ['SCHEDULED', 'CONFIRMED'],
  Completed: 'COMPLETED',
  Cancelled: 'CANCELLED',
  'No-show': 'NO_SHOW',
};

// Maps TanStack Table column ids to backend sortBy fields
const SORT_BY_MAP: Record<string, string> = {
  date: 'slot.startTime',
  status: 'status',
  payment: 'paymentStatus',
};

export default function DoctorAppointmentsPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AppointmentTab>('Today');
  const [drawer, setDrawer] = useState(false);
  const [dialog, setDialog] = useState<'cancel' | 'reschedule' | null>(null);
  const [notice, setNotice] = useState('');
  const [searchValue, setSearchValue] = useState('');
  // TanStack Table (server-side) state
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [selectedAppointment, setSelectedAppointment] = useState<DoctorAppointmentUI | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<Date | null>(null);

  // Fetch available slots for rescheduling when dialog opens
  // Use the selected date (or appointment's date as default) as startDate
  const effectiveStartDate =
    rescheduleDate || (selectedAppointment ? new Date(selectedAppointment.startTime) : undefined);
  const effectiveEndDate = effectiveStartDate
    ? new Date(effectiveStartDate.getTime() + 24 * 60 * 60 * 1000)
    : undefined;

  const { data: availableSlotsData, isLoading: isLoadingSlots } = useAvailableSlotsForReschedule(
    dialog === 'reschedule' && selectedAppointment ? selectedAppointment.doctorId : undefined,
    effectiveStartDate,
    effectiveEndDate
  );
  // console.log('Available slots for reschedule:', availableSlotsData, 'Loading:', isLoadingSlots);

  // Format available slots for the dropdown
  const availableSlots = availableSlotsData || [];

  // Handle date change in reschedule dialog
  const handleRescheduleDateChange = (date: Date) => {
    setRescheduleDate(date);
  };

  // Fetch ALL appointments once (without status filter) for stable tab counts
  // We only pass search and pagination filters, not status
  const {
    data: allAppointmentsData,
    isLoading,
    error,
    refetch,
  } = useDoctorAppointments({
    patientSearch: searchValue || undefined,
    page: 1,
    limit: 100, // Fetch more to cover all tabs
  });

  // Always start on the first page when the tab or search changes
  useEffect(() => {
    setPageIndex(0);
  }, [tab, searchValue]);

  // Server-side filtered/sorted/paginated appointments for the current tab view
  const columnStatus = columnFilters.find((f) => f.id === 'status')?.value as string | undefined;
  const status =
    columnStatus && columnStatus !== 'All' ? STATUS_FILTER_MAP[columnStatus] : TAB_STATUS[tab];
  const dateRange =
    tab === 'Today' && (!columnStatus || columnStatus === 'All') ? 'today' : undefined;

  const sort = sorting[0];
  const sortBy = sort ? SORT_BY_MAP[sort.id] : undefined;
  const sortOrder = sort?.desc ? 'desc' : 'asc';

  const { data: tableData, refetch: refetchTable } = useDoctorAppointments({
    page: pageIndex + 1,
    limit: pageSize,
    patientSearch: searchValue || undefined,
    status,
    dateRange,
    sortBy,
    sortOrder,
  });

  const appointments = tableData?.data || [];
  const pageCount = tableData?.meta?.totalPages ?? 0;
  const total = tableData?.meta?.total ?? 0;

  // Clamp the page index when the total page count shrinks (e.g. fewer results)
  useEffect(() => {
    if (pageCount > 0 && pageIndex >= pageCount) {
      setPageIndex(pageCount - 1);
    }
  }, [pageCount, pageIndex]);

  // Update search filter
  const handleSearchChange = (value: string) => {
    setSearchValue(value);
    // Note: search triggers refetch via the query key change in useDoctorAppointments
  };

  // TanStack Table change handlers -> update server-side state and refetch
  const handlePageChange = useCallback((nextPageIndex: number) => {
    setPageIndex(nextPageIndex);
  }, []);

  const handlePageSizeChange = useCallback((nextPageSize: number) => {
    setPageSize(nextPageSize);
    setPageIndex(0);
  }, []);

  const handleSortingChange = useCallback((nextSorting: SortingState) => {
    setSorting(nextSorting);
  }, []);

  const handleColumnFilterChange = useCallback((nextFilters: ColumnFiltersState) => {
    setColumnFilters(nextFilters);
    setPageIndex(0);
  }, []);

  const handleTabChange = (newTab: AppointmentTab) => {
    setTab(newTab);
    // Tab changes the server-side status/dateRange filter; page resets to 0 via effect above
  };

  // Mutations
  const cancelMutation = useCancelAppointmentAsDoctor();
  const rescheduleMutation = useRescheduleAppointmentAsDoctor();

  // Transform and filter appointments by tab
  const allAppointments = allAppointmentsData?.data || [];

  // Tab badge counts are computed client-side over the full result set
  // (unchanged behavior); the table below is server-side paginated/filtered.
  const appointmentsByTab = allAppointments.reduce(
    (acc, apt) => {
      const appointmentTab = getAppointmentTabByDate(apt);
      if (!acc[appointmentTab]) acc[appointmentTab] = [];
      acc[appointmentTab].push(apt);
      return acc;
    },
    {} as Record<AppointmentTab, DoctorAppointmentUI[]>
  );

  // Ensure all tabs exist
  const tabKeys: AppointmentTab[] = ['Today', 'Upcoming', 'Completed', 'Cancelled', 'No-show'];
  tabKeys.forEach((key) => {
    if (!appointmentsByTab[key]) appointmentsByTab[key] = [];
  });

  const tabCounts = {
    Today: appointmentsByTab.Today.length,
    Upcoming: appointmentsByTab.Upcoming.length,
    Completed: appointmentsByTab.Completed.length,
    Cancelled: appointmentsByTab.Cancelled.length,
    'No-show': appointmentsByTab['No-show'].length,
  };

  const handleView = (appointment: DoctorAppointment) => {
    // Find the full appointment with additional fields from allAppointments
    const fullAppointment =
      allAppointments.find((a) => a.id === appointment.id) || (appointment as DoctorAppointmentUI);
    setSelectedAppointment(fullAppointment);
    setDrawer(true);
  };

  const handleStartConsultation = (appointment: DoctorAppointment) => {
    // Find the full appointment with additional fields from allAppointments
    const fullAppointment =
      allAppointments.find((a) => a.id === appointment.id) || (appointment as DoctorAppointmentUI);

    // Navigate to consultation page with appointment ID
    setDrawer(false);
    router.push(`/doctor/consultation/${fullAppointment.id}`);
  };

  const handleReschedule = (appointment: DoctorAppointment) => {
    const fullAppointment =
      allAppointments.find((a) => a.id === appointment.id) || (appointment as DoctorAppointmentUI);
    setSelectedAppointment(fullAppointment);
    setRescheduleDate(fullAppointment.startTime ? new Date(fullAppointment.startTime) : null);
    setDrawer(false);
    setDialog('reschedule');
  };

  const handleCancel = (appointment: DoctorAppointment) => {
    const fullAppointment =
      allAppointments.find((a) => a.id === appointment.id) || (appointment as DoctorAppointmentUI);
    setSelectedAppointment(fullAppointment);
    setDrawer(false);
    setDialog('cancel');
  };

  const handleCancelConfirm = async () => {
    if (!selectedAppointment) return;

    try {
      await cancelMutation.mutateAsync({
        id: selectedAppointment.id,
        reason: 'Cancelled by doctor',
        triggerRefund: true,
      });
      setDialog(null);
      setNotice('Appointment cancelled. Patient will receive a notification.');
      void refetch();
    } catch (_error) {
      setNotice('Failed to cancel appointment. Please try again.');
    }
  };

  const handleRescheduleConfirm = async (slotId: string, slotTime: string) => {
    if (!selectedAppointment || !slotId) return;

    try {
      await rescheduleMutation.mutateAsync({
        id: selectedAppointment.id,
        newSlotId: slotId,
      });
      setDialog(null);
      setNotice(`Appointment rescheduled to ${slotTime}. Patient will receive a notification.`);
      void refetch();
    } catch (_error) {
      setNotice('Failed to reschedule appointment. Please try again.');
    }
  };

  const dismissNotice = () => setNotice('');

  const reload = () => {
    setNotice('Refreshing...');
    void refetch();
    void refetchTable();
    setTimeout(() => setNotice('Data refreshed.'), 650);
  };

  return (
    <ProtectedRoute allowedRoles={[UserType.DOCTOR]} fallbackPath="/login">
      <DoctorPortalShell active="Appointments">
        <div className="flex flex-col gap-5">
          <Notice message={notice} onDismiss={dismissNotice} />

          <section className="border-border bg-card rounded-2xl border p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-black">Appointment management</h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  Review your patient schedule and care actions.
                </p>
              </div>
              <button className="bg-primary text-primary-foreground flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold">
                <CalendarDays className="size-4" />
                Set availability
              </button>
            </div>

            <AppointmentTabs activeTab={tab} onChange={handleTabChange} counts={tabCounts} />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <SearchFilter value={searchValue} onChange={handleSearchChange} />
              <p className="text-muted-foreground text-xs">
                <span className="text-primary font-bold">{total}</span> appointments
              </p>
            </div>
          </section>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="border-primary h-8 w-8 animate-spin rounded-full border-b-2" />
            </div>
          ) : error ? (
            <div className="text-destructive py-12 text-center">
              Failed to load appointments.{' '}
              <button onClick={() => refetch()} className="underline">
                Retry
              </button>
            </div>
          ) : appointments.length > 0 ? (
            <AppointmentTable
              appointments={appointments}
              pageCount={pageCount}
              total={total}
              pageIndex={pageIndex}
              pageSize={pageSize}
              sorting={sorting}
              columnFilters={columnFilters}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
              onSortingChange={handleSortingChange}
              onColumnFiltersChange={handleColumnFilterChange}
              onView={handleView}
              onStartConsultation={handleStartConsultation}
              onReschedule={handleReschedule}
            />
          ) : (
            <EmptyState
              tab={tab}
              onClearFilters={() => {
                setSearchValue('');
              }}
            />
          )}

          <AppointmentDrawer
            isOpen={drawer}
            onClose={() => setDrawer(false)}
            appointment={selectedAppointment}
            onStartConsultation={() => {
              if (selectedAppointment) {
                handleStartConsultation(selectedAppointment);
              }
            }}
            onReschedule={() => {
              if (selectedAppointment) {
                handleReschedule(selectedAppointment);
              }
            }}
            onCancel={() => {
              if (selectedAppointment) {
                handleCancel(selectedAppointment);
              }
            }}
          />

          <CancelDialog
            isOpen={dialog === 'cancel'}
            onClose={() => setDialog(null)}
            onConfirm={handleCancelConfirm}
            appointment={selectedAppointment}
          />

          <RescheduleDialog
            isOpen={dialog === 'reschedule'}
            onClose={() => {
              setDialog(null);
              setRescheduleDate(null); // Reset date when closing
            }}
            onConfirm={handleRescheduleConfirm}
            onDateChange={handleRescheduleDateChange}
            appointment={selectedAppointment}
            availableSlots={availableSlots}
            isLoading={isLoadingSlots}
          />

          <div className="flex justify-end">
            <button
              onClick={reload}
              className="text-muted-foreground hover:text-primary flex items-center gap-2 text-xs font-bold"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Refresh appointments
            </button>
          </div>
        </div>
      </DoctorPortalShell>
    </ProtectedRoute>
  );
}
