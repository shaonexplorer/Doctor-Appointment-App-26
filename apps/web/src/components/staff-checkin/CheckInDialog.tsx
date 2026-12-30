'use client';

import * as React from 'react';
import type { Appointment } from './StaffCheckin';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { CheckCheck, Loader2, UserRound, CreditCard, DollarSign, FileText } from 'lucide-react';
import { cn } from '@/lib/utils';

// Frontend display values (normalized from backend)
const PAYMENT_OPTIONS: readonly ['Pending', 'Paid'] = ['Pending', 'Paid'];

// Map frontend display values to backend enum values
const paymentStatusToBackend: Record<string, 'PENDING' | 'PAID'> = {
  Pending: 'PENDING',
  Paid: 'PAID',
};

export interface CheckInDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment: Appointment;
  onConfirm: (
    appointmentId: string,
    paymentStatus: 'PENDING' | 'PAID',
    notes: string | undefined
  ) => void;
  /** Whether the check-in mutation for this appointment is in flight */
  checkingIn: boolean;
}

export function CheckInDialog({
  open,
  onOpenChange,
  appointment,
  onConfirm,
  checkingIn,
}: CheckInDialogProps) {
  // appointment.payment is now normalized (e.g., 'Pending' or 'Paid')
  const [paymentStatus, setPaymentStatus] = React.useState<'Pending' | 'Paid'>(
    appointment.payment === 'Paid' ? 'Paid' : 'Pending'
  );
  const [notes, setNotes] = React.useState<string>('');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogClose />
        <DialogHeader>
          <DialogTitle>Confirm patient check-in</DialogTitle>
          <DialogDescription>
            Check in <strong>{appointment.patientName}</strong> for their appointment with{' '}
            <strong>{appointment.doctor}</strong> at {appointment.time}.
          </DialogDescription>
        </DialogHeader>
        <div className="mb-4 flex items-center gap-3 rounded-lg border p-3">
          <UserRound className="text-muted-foreground size-5" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium">{appointment.patientName}</p>
            <p className="text-muted-foreground text-xs">
              {appointment.id} · {appointment.doctor} · {appointment.time}
            </p>
          </div>
        </div>
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <label className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Payment status
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_OPTIONS.map((value) => (
                <label
                  key={value}
                  onClick={() => setPaymentStatus(value)}
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                    paymentStatus === value
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'border-border bg-background text-foreground hover:bg-muted/50'
                  )}
                >
                  <input
                    type="radio"
                    name="checkin-payment-status"
                    value={value}
                    checked={paymentStatus === value}
                    onChange={() => setPaymentStatus(value)}
                    className="accent-primary"
                    aria-label={`Mark payment as ${value.toLowerCase()}`}
                  />
                  {value === 'Pending' ? (
                    <>
                      <CreditCard className="size-4" aria-hidden="true" />
                      Pending
                    </>
                  ) : (
                    <>
                      <DollarSign className="size-4" aria-hidden="true" />
                      Paid
                    </>
                  )}
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-muted-foreground flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase">
              <FileText className="size-3.5" aria-hidden="true" />
              Check-in notes (optional)
            </label>
            <Textarea
              placeholder="Add any check-in notes (e.g., patient arrived early, special requirements)..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-[80px] resize-none text-sm"
              maxLength={500}
              disabled={checkingIn}
              aria-label="Check-in notes"
            />
            <p className="text-muted-foreground text-right text-xs">
              {notes.length}/500 characters
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={checkingIn}
          >
            Cancel
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={() =>
              onConfirm(
                appointment.id,
                paymentStatusToBackend[paymentStatus],
                notes.trim() || undefined
              )
            }
            disabled={checkingIn}
            className="gap-1.5"
          >
            {checkingIn ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Checking in…
              </>
            ) : (
              <>
                <CheckCheck className="size-3.5" aria-hidden="true" />
                Confirm check-in
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
