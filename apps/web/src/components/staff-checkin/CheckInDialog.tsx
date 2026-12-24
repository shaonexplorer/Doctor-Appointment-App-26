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
import { CheckCheck, Loader2, UserRound, CreditCard, DollarSign } from 'lucide-react';
import { cn } from '@/lib/utils';

const PAYMENT_OPTIONS: readonly ['PENDING', 'PAID'] = ['PENDING', 'PAID'];

export interface CheckInDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment: Appointment;
  onConfirm: (appointmentId: string, paymentStatus: 'PENDING' | 'PAID') => void;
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
  const [paymentStatus, setPaymentStatus] = React.useState<'PENDING' | 'PAID'>(
    appointment.payment === 'Paid' ? 'PAID' : 'PENDING'
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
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
        <div className="space-y-3">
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
                  {value === 'PENDING' ? (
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
            onClick={() => onConfirm(appointment.id, paymentStatus)}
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
