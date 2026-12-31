/**
 * Payment Service
 * Business logic for payment and refund operations
 */

import type { PrismaClient, Payment, Refund } from '@prisma/client';
import {
  PaymentStatus,
  PaymentMethod,
  RefundStatus,
  AppointmentStatus,
  UserType,
} from '@prisma/client';
import { AppError } from '../../../shared/middleware/errorHandler';
import type {
  Payment as PaymentType,
  Refund as RefundType,
  PaymentCreateInput,
  PaymentUpdateInput,
  PaymentFilters,
  RefundCreateInput,
  RefundUpdateInput,
  RefundFilters,
  BillingInfoResponse,
} from '../types';
import type {
  PaymentRepository,
  RefundRepository,
  AppointmentRepository,
} from '../../../repositories';

/**
 * Convert Prisma Decimal fields to numbers
 */
function convertPayment(payment: Payment & { refunds?: Refund[] }): PaymentType {
  return {
    ...payment,
    amount: Number(payment.amount),
    amountPaid: Number(payment.amountPaid),
    paymentMethodDetails: payment.paymentMethodDetails as Record<string, unknown> | null,
    gatewayResponse: payment.gatewayResponse as Record<string, unknown> | null,
    refunds: payment.refunds?.map((r) => convertRefund(r)),
  };
}

function convertRefund(refund: Refund): RefundType {
  return {
    ...refund,
    amount: Number(refund.amount),
    gatewayResponse: refund.gatewayResponse as Record<string, unknown> | null,
  };
}

export class PaymentService {
  constructor(
    private paymentRepository: PaymentRepository,
    private refundRepository: RefundRepository,
    private appointmentRepository: AppointmentRepository,
    private prisma: PrismaClient
  ) {}

  /**
   * Create a payment record for an appointment
   * Called when an appointment is booked
   */
  async createPayment(data: PaymentCreateInput): Promise<PaymentType> {
    // Verify appointment exists
    const appointment = await this.appointmentRepository.findById(data.appointmentId);
    if (!appointment) {
      throw new AppError('NOT_FOUND', 'Appointment not found', 404);
    }

    // Check if payment already exists for this appointment
    const existingPayment = await this.paymentRepository.findByAppointmentId(data.appointmentId);
    if (existingPayment) {
      throw new AppError('CONFLICT', 'Payment already exists for this appointment', 409);
    }

    // Validate amount matches doctor's fee
    const doctorProfile = await this.prisma.doctorProfile.findUnique({
      where: { userId: appointment.doctorId },
      select: { fee: true },
    });

    if (doctorProfile && Number(doctorProfile.fee) !== data.amount) {
      throw new AppError('BAD_REQUEST', 'Payment amount does not match doctor fee', 400);
    }

    // Create payment record
    const payment = await this.paymentRepository.create({
      ...data,
      status: PaymentStatus.PENDING,
    });

    // Update appointment payment status to PENDING (already default, but explicit)
    await this.appointmentRepository.update(data.appointmentId, {
      paymentStatus: PaymentStatus.PENDING,
    });

    return convertPayment(payment);
  }

  /**
   * Create payment from appointment booking (internal use)
   * Uses appointment's doctor fee automatically
   */
  async createPaymentFromAppointment(
    appointmentId: string,
    patientId: string,
    paymentMethod: PaymentMethod = PaymentMethod.OTHER,
    paymentMethodDetails?: Record<string, unknown> | null,
    notes?: string | null
  ): Promise<PaymentType> {
    const appointment = await this.appointmentRepository.findById(appointmentId);
    if (!appointment) {
      throw new AppError('NOT_FOUND', 'Appointment not found', 404);
    }

    const doctorProfile = await this.prisma.doctorProfile.findUnique({
      where: { userId: appointment.doctorId },
      select: { fee: true },
    });

    if (!doctorProfile) {
      throw new AppError('NOT_FOUND', 'Doctor profile not found', 404);
    }

    const amount = Number(doctorProfile.fee);

    return this.createPayment({
      appointmentId,
      patientId,
      doctorId: appointment.doctorId,
      amount,
      currency: 'USD',
      paymentMethod,
      paymentMethodDetails,
      notes,
    });
  }

  /**
   * Get payment by ID
   */
  async getPayment(id: string, userId: string, userType: UserType): Promise<PaymentType> {
    const payment = await this.paymentRepository.findById(id);
    if (!payment) {
      throw new AppError('NOT_FOUND', 'Payment not found', 404);
    }

    // Check authorization
    const isPatient = payment.patientId === userId;
    const isDoctor = payment.doctorId === userId;
    const isAdminOrStaff = userType === UserType.ADMIN || userType === UserType.STAFF;

    if (!isPatient && !isDoctor && !isAdminOrStaff) {
      throw new AppError('FORBIDDEN', 'Not authorized to view this payment', 403);
    }

    return convertPayment(payment);
  }

  /**
   * Get payment by appointment ID
   */
  async getPaymentByAppointmentId(
    appointmentId: string,
    userId: string,
    userType: UserType
  ): Promise<PaymentType | null> {
    const appointment = await this.appointmentRepository.findById(appointmentId);
    if (!appointment) {
      throw new AppError('NOT_FOUND', 'Appointment not found', 404);
    }

    // Check authorization
    const isPatient = appointment.patientId === userId;
    const isDoctor = appointment.doctorId === userId;
    const isAdminOrStaff = userType === UserType.ADMIN || userType === UserType.STAFF;

    if (!isPatient && !isDoctor && !isAdminOrStaff) {
      throw new AppError('FORBIDDEN', 'Not authorized to view this payment', 403);
    }

    const payment = await this.paymentRepository.findByAppointmentId(appointmentId);
    return payment ? convertPayment(payment) : null;
  }

  /**
   * Update payment
   */
  async updatePayment(
    id: string,
    userId: string,
    userType: UserType,
    data: PaymentUpdateInput
  ): Promise<PaymentType> {
    const payment = await this.paymentRepository.findById(id);
    if (!payment) {
      throw new AppError('NOT_FOUND', 'Payment not found', 404);
    }

    // Check authorization - only admin/staff can update payments
    const isAdminOrStaff = userType === UserType.ADMIN || userType === UserType.STAFF;
    if (!isAdminOrStaff) {
      throw new AppError('FORBIDDEN', 'Not authorized to update this payment', 403);
    }

    // If status is being changed to PAID, set paidAt
    if (data.status === PaymentStatus.PAID && payment.status !== PaymentStatus.PAID) {
      data.paidAt = new Date().toISOString();
      data.amountPaid = data.amountPaid ?? payment.amount;
    }

    // If status is being changed to REFUNDED, update appointment
    if (data.status === PaymentStatus.REFUNDED && payment.status !== PaymentStatus.REFUNDED) {
      await this.appointmentRepository.update(payment.appointmentId, {
        paymentStatus: PaymentStatus.REFUNDED,
      });
    }

    const updatedPayment = await this.paymentRepository.update(id, data);

    // Sync appointment payment status
    await this.syncAppointmentPaymentStatus(payment.appointmentId);

    return convertPayment(updatedPayment);
  }

  /**
   * Update payment status (simplified for staff)
   */
  async updatePaymentStatus(
    id: string,
    userId: string,
    userType: UserType,
    status: PaymentStatus,
    amountPaid?: number,
    externalTransactionId?: string,
    gatewayResponse?: Record<string, unknown>
  ): Promise<PaymentType> {
    // Look up the payment by ID. If the caller passed an appointment ID (fallback
    // when no payment record ID is available), resolve it via the appointment.
    let payment = await this.paymentRepository.findById(id);
    if (!payment) {
      const paymentByAppt = await this.paymentRepository.findByAppointmentId(id);
      if (paymentByAppt) {
        payment = paymentByAppt;
      }
    }
    if (!payment) {
      throw new AppError('NOT_FOUND', 'Payment not found', 404);
    }

    const isAdminOrStaff = userType === UserType.ADMIN || userType === UserType.STAFF;
    if (!isAdminOrStaff) {
      throw new AppError('FORBIDDEN', 'Not authorized to update payment status', 403);
    }

    const updateData: Partial<PaymentUpdateInput> = {
      status,
      paidAt: status === PaymentStatus.PAID ? new Date().toISOString() : undefined,
      amountPaid:
        amountPaid ?? (status === PaymentStatus.PAID ? Number(payment.amount) : undefined),
      externalTransactionId,
      gatewayResponse,
    };

    const updatedPayment = await this.paymentRepository.update(payment.id, updateData);

    // Sync appointment payment status
    await this.syncAppointmentPaymentStatus(payment.appointmentId);

    return convertPayment(updatedPayment);
  }

  /**
   * List payments with filters
   */
  async listPayments(
    filters: PaymentFilters,
    userId: string,
    userType: UserType
  ): Promise<{ data: PaymentType[]; meta: { total: number; totalPages: number } }> {
    // Admin/Staff can see all payments
    // Patients can only see their own
    // Doctors can only see their own
    const isAdminOrStaff = userType === UserType.ADMIN || userType === UserType.STAFF;

    if (!isAdminOrStaff) {
      if (userType === UserType.PATIENT) {
        filters.patientId = userId;
      } else if (userType === UserType.DOCTOR) {
        filters.doctorId = userId;
      }
    }

    const result = await this.paymentRepository.findMany(filters);
    return {
      data: result.data.map(convertPayment),
      meta: result.meta,
    };
  }

  /**
   * Create a refund
   */
  async createRefund(
    data: RefundCreateInput,
    userId: string,
    userType: UserType
  ): Promise<RefundType> {
    // Check authorization - only admin/staff can create refunds
    const isAdminOrStaff = userType === UserType.ADMIN || userType === UserType.STAFF;
    if (!isAdminOrStaff) {
      throw new AppError('FORBIDDEN', 'Not authorized to create refunds', 403);
    }

    // Verify payment exists
    const payment = await this.paymentRepository.findById(data.paymentId);
    if (!payment) {
      throw new AppError('NOT_FOUND', 'Payment not found', 404);
    }

    // Verify appointment exists and matches
    const appointment = await this.appointmentRepository.findById(data.appointmentId);
    if (!appointment) {
      throw new AppError('NOT_FOUND', 'Appointment not found', 404);
    }

    if (appointment.id !== payment.appointmentId) {
      throw new AppError('BAD_REQUEST', 'Appointment does not match payment', 400);
    }

    // Check if refund amount is valid (<= amount paid)
    const totalRefunded = await this.refundRepository.getTotalRefundedForPayment(data.paymentId);
    const availableForRefund = Number(payment.amountPaid) - totalRefunded;

    if (data.amount > availableForRefund) {
      throw new AppError(
        'BAD_REQUEST',
        `Refund amount exceeds available amount (${availableForRefund})`,
        400
      );
    }

    // Check if appointment is cancelled or completed (eligible for refund)
    if (
      appointment.status !== AppointmentStatus.CANCELLED &&
      appointment.status !== AppointmentStatus.COMPLETED &&
      appointment.status !== AppointmentStatus.NO_SHOW
    ) {
      throw new AppError(
        'BAD_REQUEST',
        'Refunds only allowed for cancelled, completed, or no-show appointments',
        400
      );
    }

    // Create refund record
    const refund = await this.refundRepository.create({
      ...data,
      status: RefundStatus.PENDING,
      processedBy: userId,
    });

    // Update payment status based on refund amount
    const newTotalRefunded = totalRefunded + data.amount;
    if (newTotalRefunded >= Number(payment.amountPaid)) {
      await this.paymentRepository.update(payment.id, { status: PaymentStatus.REFUNDED });
      await this.appointmentRepository.update(appointment.id, {
        paymentStatus: PaymentStatus.REFUNDED,
      });
    } else if (newTotalRefunded > 0) {
      await this.paymentRepository.update(payment.id, { status: PaymentStatus.PARTIAL });
      await this.appointmentRepository.update(appointment.id, {
        paymentStatus: PaymentStatus.PARTIAL,
      });
    }

    return convertRefund(refund);
  }

  /**
   * Get refund by ID
   */
  async getRefund(id: string, userId: string, userType: UserType): Promise<RefundType> {
    const refund = await this.refundRepository.findById(id);
    if (!refund) {
      throw new AppError('NOT_FOUND', 'Refund not found', 404);
    }

    // Check authorization via payment
    const payment = await this.paymentRepository.findById(refund.paymentId);
    if (!payment) {
      throw new AppError('NOT_FOUND', 'Associated payment not found', 404);
    }

    const isPatient = payment.patientId === userId;
    const isDoctor = payment.doctorId === userId;
    const isAdminOrStaff = userType === UserType.ADMIN || userType === UserType.STAFF;

    if (!isPatient && !isDoctor && !isAdminOrStaff) {
      throw new AppError('FORBIDDEN', 'Not authorized to view this refund', 403);
    }

    return convertRefund(refund);
  }

  /**
   * Update refund status
   */
  async updateRefundStatus(
    id: string,
    userId: string,
    userType: UserType,
    status: RefundStatus,
    externalRefundId?: string,
    gatewayResponse?: Record<string, unknown>
  ): Promise<RefundType> {
    const refund = await this.refundRepository.findById(id);
    if (!refund) {
      throw new AppError('NOT_FOUND', 'Refund not found', 404);
    }

    // Check authorization - only admin/staff can update refunds
    const isAdminOrStaff = userType === UserType.ADMIN || userType === UserType.STAFF;
    if (!isAdminOrStaff) {
      throw new AppError('FORBIDDEN', 'Not authorized to update refund status', 403);
    }

    const updateData: RefundUpdateInput = {
      status,
      processedAt: status === RefundStatus.COMPLETED ? new Date().toISOString() : undefined,
      externalRefundId,
      gatewayResponse,
    };

    const updatedRefund = await this.refundRepository.update(id, updateData);

    // If refund is completed, update payment status
    if (status === RefundStatus.COMPLETED) {
      const payment = await this.paymentRepository.findById(refund.paymentId);
      if (payment) {
        const totalRefunded = await this.refundRepository.getTotalRefundedForPayment(payment.id);
        if (totalRefunded >= Number(payment.amountPaid)) {
          await this.paymentRepository.update(payment.id, { status: PaymentStatus.REFUNDED });
          await this.appointmentRepository.update(payment.appointmentId, {
            paymentStatus: PaymentStatus.REFUNDED,
          });
        } else if (totalRefunded > 0) {
          await this.paymentRepository.update(payment.id, { status: PaymentStatus.PARTIAL });
          await this.appointmentRepository.update(payment.appointmentId, {
            paymentStatus: PaymentStatus.PARTIAL,
          });
        }
      }
    }

    // If refund failed, revert payment status if needed
    if (status === RefundStatus.FAILED && refund.status === RefundStatus.COMPLETED) {
      const payment = await this.paymentRepository.findById(refund.paymentId);
      if (payment) {
        const totalRefunded = await this.refundRepository.getTotalRefundedForPayment(payment.id);
        if (totalRefunded === 0) {
          await this.paymentRepository.update(payment.id, { status: PaymentStatus.PAID });
          await this.appointmentRepository.update(payment.appointmentId, {
            paymentStatus: PaymentStatus.PAID,
          });
        } else if (totalRefunded < Number(payment.amountPaid)) {
          await this.paymentRepository.update(payment.id, { status: PaymentStatus.PARTIAL });
          await this.appointmentRepository.update(payment.appointmentId, {
            paymentStatus: PaymentStatus.PARTIAL,
          });
        }
      }
    }

    return convertRefund(updatedRefund);
  }

  /**
   * List refunds with filters
   */
  async listRefunds(
    filters: RefundFilters,
    userId: string,
    userType: UserType
  ): Promise<{ data: RefundType[]; meta: { total: number; totalPages: number } }> {
    const isAdminOrStaff = userType === UserType.ADMIN || userType === UserType.STAFF;

    if (!isAdminOrStaff) {
      // For non-admin users, we need to filter by their payments
      // This is a simplified approach - in production you'd join through payments
      throw new AppError('FORBIDDEN', 'Not authorized to list refunds', 403);
    }

    const result = await this.refundRepository.findMany(filters);
    return {
      data: result.data.map(convertRefund),
      meta: result.meta,
    };
  }

  /**
   * Get billing information for an appointment
   */
  async getBillingInfo(
    appointmentId: string,
    userId: string,
    userType: UserType
  ): Promise<BillingInfoResponse> {
    const appointment = await this.appointmentRepository.findById(appointmentId);
    if (!appointment) {
      throw new AppError('NOT_FOUND', 'Appointment not found', 404);
    }

    // Check authorization
    const isPatient = appointment.patientId === userId;
    const isDoctor = appointment.doctorId === userId;
    const isAdminOrStaff = userType === UserType.ADMIN || userType === UserType.STAFF;

    if (!isPatient && !isDoctor && !isAdminOrStaff) {
      throw new AppError('FORBIDDEN', 'Not authorized to view billing info', 403);
    }

    // Get payment
    const payment = await this.paymentRepository.findByAppointmentId(appointmentId);

    // Get refunds
    const refunds = payment ? await this.refundRepository.findByPaymentId(payment.id) : [];

    // Get doctor profile for specialty
    const doctorProfile = await this.prisma.doctorProfile.findUnique({
      where: { userId: appointment.doctorId },
      select: { specialty: true },
    });

    // Calculate amounts
    const amount = payment?.amount ?? 0;
    const amountPaid = payment?.amountPaid ?? 0;
    const amountRefunded = refunds.reduce((sum, r) => sum + Number(r.amount), 0);

    return {
      appointmentId: appointment.id,
      patientId: appointment.patientId,
      patientName: `${appointment.patient?.firstName} ${appointment.patient?.lastName}`,
      patientEmail: appointment.patient?.email ?? '',
      doctorId: appointment.doctorId,
      doctorName: `Dr. ${appointment.doctor?.firstName} ${appointment.doctor?.lastName}`,
      specialty: doctorProfile?.specialty ?? 'Unknown',
      consultationType: appointment.consultationType,
      appointmentDate: appointment.slot?.startTime ?? appointment.createdAt,
      amount: Number(amount),
      amountPaid: Number(amountPaid),
      amountRefunded: Number(amountRefunded),
      paymentStatus: appointment.paymentStatus,
      paymentMethod: payment?.paymentMethod ?? null,
      paymentMethodDetails: payment?.paymentMethodDetails ?? null,
      refunds: refunds.map((r) => ({
        id: r.id,
        amount: Number(r.amount),
        reason: r.reason,
        status: r.status,
        processedAt: r.processedAt,
      })),
    };
  }

  /**
   * Sync appointment payment status with payment record
   */
  private async syncAppointmentPaymentStatus(appointmentId: string): Promise<void> {
    const payment = await this.paymentRepository.findByAppointmentId(appointmentId);
    if (payment) {
      await this.appointmentRepository.update(appointmentId, {
        paymentStatus: payment.status,
      });
    }
  }

  /**
   * Process payment webhook (for Stripe, Razorpay, etc.)
   */
  async processPaymentWebhook(
    externalTransactionId: string,
    status: 'succeeded' | 'failed' | 'refunded',
    gatewayResponse: Record<string, unknown>,
    amountPaid?: number
  ): Promise<PaymentType | null> {
    const payment = await this.paymentRepository.findByExternalTransactionId(externalTransactionId);
    if (!payment) {
      // Log but don't throw - webhook might be for unknown transaction
      console.warn(`Payment webhook received for unknown transaction: ${externalTransactionId}`);
      return null;
    }

    let newStatus: PaymentStatus;
    switch (status) {
      case 'succeeded':
        newStatus = PaymentStatus.PAID;
        break;
      case 'refunded':
        newStatus = PaymentStatus.REFUNDED;
        break;
      case 'failed':
      default:
        newStatus = PaymentStatus.FAILED;
        break;
    }

    return this.updatePayment(payment.id, 'system', UserType.ADMIN, {
      status: newStatus,
      amountPaid: amountPaid ?? payment.amount,
      gatewayResponse,
      externalTransactionId,
      paidAt: newStatus === PaymentStatus.PAID ? new Date().toISOString() : undefined,
    });
  }
}

// Factory function for dependency injection
export function createPaymentService(
  paymentRepository: PaymentRepository,
  refundRepository: RefundRepository,
  appointmentRepository: AppointmentRepository,
  prisma: PrismaClient
): PaymentService {
  return new PaymentService(paymentRepository, refundRepository, appointmentRepository, prisma);
}
