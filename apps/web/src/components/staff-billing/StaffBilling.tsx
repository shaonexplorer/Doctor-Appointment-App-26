'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Check, Download, Printer, Receipt, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  usePayments,
  transformAppointmentsToPaymentFormat,
  type AdminPaymentData,
} from '@/hooks/usePayments';
import type { PaymentStatus } from '@doctor-appointment-app/shared';

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(amount);
}

type TransactionStatus = PaymentStatus;

interface Transaction {
  id: string;
  patient: string;
  doctor: string;
  appointment: string;
  amount: string;
  status: TransactionStatus;
  date: string;
}

function mapToTransaction(payment: AdminPaymentData): Transaction {
  return {
    id: payment.id,
    patient: payment.patientName,
    doctor: payment.doctorName,
    appointment: payment.appointmentId,
    amount: formatMoney(payment.amount),
    status: payment.paymentStatus,
    date: `${payment.date} · ${payment.time}`,
  };
}

export function StaffBilling() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'All statuses' | PaymentStatus>('All statuses');
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [notice, setNotice] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [doctorFilter, setDoctorFilter] = useState<'All doctors' | string>('All doctors');

  // Fetch real payment data from the API (appointments with billing info)
  const {
    data: paymentsResponse,
    isLoading,
    isError,
    error,
    refetch,
  } = usePayments({
    page: 1,
    limit: 100,
    search: query,
    dateFrom: startDate,
    dateTo: endDate,
  });

  const payments = paymentsResponse?.data || [];
  const transformedPayments = useMemo(
    () => transformAppointmentsToPaymentFormat(payments),
    [payments]
  );

  // Derive unique doctors from the fetched data for the filter dropdown
  const doctors = useMemo(
    () => ['All doctors', ...Array.from(new Set(transformedPayments.map((p) => p.doctorName)))],
    [transformedPayments]
  );

  const statusOptions = ['All statuses', 'PAID', 'PENDING', 'REFUNDED'] as const;

  // Apply client-side filters (payment status and doctor are not backend-filterable via usePayments)
  const filtered = useMemo(() => {
    return transformedPayments.filter((tx) => {
      const matchesQuery = `${tx.id} ${tx.patientName} ${tx.doctorName}`
        .toLowerCase()
        .includes(query.toLowerCase());
      const matchesStatus = status === 'All statuses' || tx.paymentStatus === status;
      const matchesDoctor = doctorFilter === 'All doctors' || tx.doctorName === doctorFilter;
      return matchesQuery && matchesStatus && matchesDoctor;
    });
  }, [transformedPayments, query, status, doctorFilter]);

  const filteredTransactions = useMemo(
    () => filtered.map(mapToTransaction),
    [filtered]
  );

  // Summary metrics computed from real data
  const summary = useMemo(() => {
    const total = filtered.reduce((sum, p) => sum + p.amount, 0);
    const paid = filtered
      .filter((p) => p.paymentStatus === 'PAID')
      .reduce((sum, p) => sum + p.amountPaid, 0);
    const pending = filtered
      .filter((p) => p.paymentStatus === 'PENDING')
      .reduce((sum, p) => sum + p.amount, 0);
    const refunded = filtered
      .filter((p) => p.paymentStatus === 'REFUNDED')
      .reduce((sum, p) => sum + p.amountRefunded, 0);
    return { total, paid, pending, refunded, count: filtered.length };
  }, [filtered]);

  const action = (text: string) => {
    setNotice(text);
    setTimeout(() => setNotice(''), 2500);
  };

  if (isError) {
    return (
      <div className="mt-8 flex flex-col gap-5">
        <div className="text-destructive flex items-center justify-center p-12">
          <p>Failed to load payments: {error instanceof Error ? error.message : 'Unknown error'}</p>
          <button
            onClick={() => refetch()}
            className="text-primary ml-3 text-sm hover:underline"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 flex flex-col gap-5">
      {/* Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Today's revenue"
          value={formatMoney(summary.paid)}
          tone="bg-[#e9f8f3] text-[#258c70]"
        />
        <Metric
          label="Pending payments"
          value={formatMoney(summary.pending)}
          tone="bg-[#fff3e7] text-[#d68b42]"
        />
        <Metric
          label="Refunded payments"
          value={formatMoney(summary.refunded)}
          tone="bg-[#fff0ef] text-[#c9776d]"
        />
        <Metric
          label="Total transactions"
          value={String(summary.count)}
          tone="bg-[#edf3ff] text-primary"
        />
      </div>

      {/* Transactions Section */}
      <section className="border-border bg-card rounded-2xl border shadow-sm">
        {/* Section Header */}
        <div className="border-border flex flex-col gap-4 border-b p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-bold">Payment transactions</h2>
            <p className="text-muted-foreground mt-1 text-xs">
              {filteredTransactions.length} transactions match your filters
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => action('Transaction export prepared')}
              className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold"
            >
              <Download className="size-3.5" />
              Export
            </Button>
            <Button
              size="sm"
              onClick={() => action('Receipt printer ready')}
              className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold"
            >
              <Printer className="size-3.5" />
              Print report
            </Button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="border-border flex flex-wrap gap-3 border-b p-4">
          <label className="relative min-w-[220px] flex-1">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <input
              aria-label="Search transactions"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search patient, doctor, or transaction ID"
              className="border-border bg-background focus:border-primary focus:ring-primary/15 h-10 w-full rounded-xl border pr-3 pl-9 text-xs outline-none focus:ring-2"
            />
          </label>
          <input
            aria-label="Start date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="border-border bg-background h-10 rounded-xl border px-3 text-xs"
          />
          <input
            aria-label="End date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="border-border bg-background h-10 rounded-xl border px-3 text-xs"
          />
          <select
            aria-label="Doctor filter"
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value as 'All doctors' | string)}
            className="border-border bg-background h-10 rounded-xl border px-3 text-xs"
          >
            {doctors.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Payment status"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'All statuses' | PaymentStatus)}
            className="border-border bg-background h-10 rounded-xl border px-3 text-xs"
          >
            {statusOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary/60 text-muted-foreground text-[10px] font-bold tracking-wider uppercase">
              <tr>
                {[
                  'Transaction ID',
                  'Patient',
                  'Doctor',
                  'Appointment',
                  'Amount',
                  'Payment status',
                  'Date',
                  'Actions',
                ].map((h) => (
                  <th key={h} className="px-5 py-3 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {filteredTransactions.map((tx) => (
                <Row key={tx.id} tx={tx} onView={() => setSelected(tx)} />
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="flex flex-col gap-3 p-4 md:hidden">
          {filteredTransactions.map((tx) => (
            <div key={tx.id} className="border-border rounded-xl border p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-bold">{tx.patient}</p>
                  <p className="text-muted-foreground mt-1 text-[11px]">
                    {tx.id} · {tx.date}
                  </p>
                </div>
                <Badge status={tx.status} />
              </div>
              <div className="mt-4 flex items-center justify-between">
                <div>
                  <p className="text-muted-foreground text-xs">{tx.doctor}</p>
                  <p className="mt-1 font-black">{tx.amount}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelected(tx)}
                  className="rounded-lg px-3 py-1.5 text-[11px] font-bold"
                >
                  View details
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Empty State */}
        {filteredTransactions.length === 0 && !isLoading && (
          <div className="text-muted-foreground p-12 text-center text-sm">
            No transactions match these filters.
          </div>
        )}
      </section>

      {/* Payment Detail Drawer */}
      {selected && (
        <PaymentDrawer tx={selected} onClose={() => setSelected(null)} onAction={action} />
      )}

      {/* Toast Notification */}
      {notice && (
        <div
          role="status"
          className="border-border bg-card fixed right-5 bottom-6 z-[70] flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg"
        >
          <Check className="text-primary size-4" />
          {notice}
        </div>
      )}
    </div>
  );
}

function Row({ tx, onView }: { tx: Transaction; onView: () => void }) {
  return (
    <tr className="hover:bg-secondary/30">
      <td className="text-primary px-5 py-4 text-xs font-bold">{tx.id}</td>
      <td className="px-5 py-4 font-bold">{tx.patient}</td>
      <td className="text-muted-foreground px-5 py-4 text-xs">{tx.doctor}</td>
      <td className="text-muted-foreground px-5 py-4 text-xs">{tx.appointment}</td>
      <td className="px-5 py-4 font-black">{tx.amount}</td>
      <td className="px-5 py-4">
        <Badge status={tx.status} />
      </td>
      <td className="text-muted-foreground px-5 py-4 text-xs whitespace-nowrap">{tx.date}</td>
      <td className="px-5 py-4">
        <Button variant="outline" size="xs" onClick={onView}>
          View
        </Button>
      </td>
    </tr>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="border-border bg-card rounded-2xl border p-4 shadow-sm">
      <div className={cn('mb-3 inline-flex rounded-lg px-2.5 py-1.5 text-lg font-black', tone)}>
        {value}
      </div>
      <p className="text-muted-foreground text-xs">{label}</p>
    </div>
  );
}

function Badge({ status }: { status: TransactionStatus }) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-1 text-[10px] font-black',
        status === 'PAID' && 'bg-[#e9f8f3] text-[#258c70]',
        status === 'PENDING' && 'bg-[#fff3e7] text-[#b8742c]',
        status === 'REFUNDED' && 'bg-[#fff0ef] text-[#bd6c63]'
      )}
    >
      {status}
    </span>
  );
}

function PaymentDrawer({
  tx,
  onClose,
  onAction,
}: {
  tx: Transaction;
  onClose: () => void;
  onAction: (text: string) => void;
}) {
  return (
    <>
      <div className="bg-foreground/20 fixed inset-0 z-50" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-label="Payment details"
        className="border-border bg-card fixed inset-y-0 right-0 z-[60] flex w-full max-w-[480px] flex-col overflow-y-auto border-l shadow-2xl"
      >
        <div className="border-border flex items-center justify-between border-b p-5">
          <div>
            <p className="text-primary text-[10px] font-bold tracking-wider uppercase">
              Payment detail
            </p>
            <h2 className="mt-1 text-lg font-black">{tx.id}</h2>
          </div>
          <button
            onClick={onClose}
            className="hover:bg-secondary rounded-lg p-2"
            aria-label="Close details"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-5 p-5">
          <div className="bg-secondary/60 rounded-2xl p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-bold">{tx.patient}</p>
                <p className="text-muted-foreground mt-1 text-xs">{tx.doctor}</p>
              </div>
              <Badge status={tx.status} />
            </div>
            <p className="mt-5 text-3xl font-black">{tx.amount}</p>
            <p className="text-muted-foreground mt-1 text-xs">{tx.date}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Info label="Appointment" value={tx.appointment} />
            <Info label="Payment method" value="Visa •••• 4242" />
            <Info label="Service" value="General consultation" />
            <Info label="Receipt number" value={`RCP-${tx.id.split('-').slice(1).join('-')}`} />
          </div>
          <div className="border-border rounded-2xl border p-5">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 text-primary grid size-10 place-items-center rounded-xl">
                <Receipt className="size-5" />
              </div>
              <div>
                <p className="font-bold">Professional receipt</p>
                <p className="text-muted-foreground text-xs">MediBook Healthcare · Tax invoice</p>
              </div>
            </div>
            <div className="border-border mt-5 flex items-center justify-between border-t pt-4 text-sm">
              <span className="text-muted-foreground">Consultation fee</span>
              <strong>{tx.amount}</strong>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Total paid</span>
              <strong className="text-primary">{tx.amount}</strong>
            </div>
          </div>
          <div className="mt-auto flex flex-wrap gap-2">
            <Button
              onClick={() =>
                onAction(
                  tx.status === 'PENDING' ? 'Payment marked as paid' : 'Payment already settled'
                )
              }
              className="bg-primary text-primary-foreground flex-1 rounded-xl px-4 py-3 text-xs font-bold"
            >
              Mark paid
            </Button>
            <Button
              variant="outline"
              onClick={() => onAction('Refund request created')}
              className="flex-1 rounded-xl px-4 py-3 text-xs font-bold"
            >
              Issue refund
            </Button>
            <Button
              variant="outline"
              onClick={() => onAction('Receipt ready to print')}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-bold"
            >
              <Printer className="size-4" />
              Print receipt
            </Button>
          </div>
        </div>
      </aside>
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-border rounded-xl border p-3">
      <p className="text-muted-foreground text-[10px] font-bold tracking-wider uppercase">
        {label}
      </p>
      <p className="mt-1 text-xs font-bold">{value}</p>
    </div>
  );
}
