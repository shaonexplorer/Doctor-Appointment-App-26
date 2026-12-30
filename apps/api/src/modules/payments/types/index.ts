/**
 * Payments Module Types
 * Type definitions for payments module
 */

import type {
  PaymentCreateInput,
  PaymentUpdateInput,
  PaymentFilters,
  RefundCreateInput,
  RefundUpdateInput,
  RefundFilters,
  BillingInfo,
} from '@doctor-appointment-app/shared';
import {
  PaymentStatus,
  PaymentMethod,
  RefundReason,
  RefundStatus,
  ConsultationType,
} from '@prisma/client';

export interface Payment {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  amount: number;
  amountPaid: number;
  currency: string;
  paymentMethod: PaymentMethod;
  paymentMethodDetails: Record<string, unknown> | null;
  status: PaymentStatus;
  paidAt: Date | null;
  externalTransactionId: string | null;
  gatewayResponse: Record<string, unknown> | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  appointment?: {
    id: string;
    status: string;
    consultationType: ConsultationType;
    slot: {
      id: string;
      startTime: Date;
      endTime: Date;
    };
    patient: {
      id: string;
      firstName: string;
      lastName: string;
      email: string;
    };
    doctor: {
      id: string;
      firstName: string;
      lastName: string;
    };
  };
  patient?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  doctor?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  refunds?: Refund[];
}

export interface Refund {
  id: string;
  paymentId: string;
  appointmentId: string;
  amount: number;
  reason: RefundReason;
  reasonNotes: string | null;
  status: RefundStatus;
  processedBy: string;
  processedAt: Date | null;
  externalRefundId: string | null;
  gatewayResponse: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
  payment?: Payment;
  appointment?: {
    id: string;
    status: string;
    consultationType: ConsultationType;
  };
  processor?: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

export interface BillingInfoResponse {
  appointmentId: string;
  patientId: string;
  patientName: string;
  patientEmail: string;
  doctorId: string;
  doctorName: string;
  specialty: string;
  consultationType: ConsultationType;
  appointmentDate: Date;
  amount: number;
  amountPaid: number;
  amountRefunded: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  paymentMethodDetails: Record<string, unknown> | null;
  refunds: Array<{
    id: string;
    amount: number;
    reason: RefundReason;
    status: RefundStatus;
    processedAt: Date | null;
  }>;
}

export type {
  PaymentCreateInput,
  PaymentUpdateInput,
  PaymentFilters,
  RefundCreateInput,
  RefundUpdateInput,
  RefundFilters,
  BillingInfo,
};
export { PaymentStatus, PaymentMethod, RefundReason, RefundStatus, ConsultationType };
