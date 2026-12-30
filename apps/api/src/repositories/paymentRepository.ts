/**
 * Payment Repository
 * Data access layer for Payment operations
 */

import type {
  PrismaClient,
  Payment,
  PaymentStatus,
  PaymentMethod,
  Refund,
  RefundStatus,
  RefundReason,
} from '@prisma/client';
import type { Prisma } from '@prisma/client';
import type {
  PaymentFilters,
  RefundFilters,
  PaginatedResponse,
} from '@doctor-appointment-app/shared';
import { UserType } from '@doctor-appointment-app/shared';

export interface PaymentWithRelations extends Payment {
  appointment: {
    id: string;
    status: string;
    consultationType: string;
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
    email: string;
  };
  refunds: Refund[];
}

export interface RefundWithRelations extends Refund {
  payment: Payment;
  appointment: {
    id: string;
    status: string;
    consultationType: string;
  };
  processor: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

export class PaymentRepository {
  constructor(private prisma: PrismaClient) {}

  /**
   * Find payment by ID with relations
   */
  async findById(id: string): Promise<PaymentWithRelations | null> {
    return this.prisma.payment.findUnique({
      where: { id },
      include: {
        appointment: {
          include: {
            slot: { select: { id: true, startTime: true, endTime: true } },
            patient: { select: { id: true, firstName: true, lastName: true, email: true } },
            doctor: { select: { id: true, firstName: true, lastName: true } },
          },
        },
        patient: { select: { id: true, firstName: true, lastName: true, email: true } },
        doctor: { select: { id: true, firstName: true, lastName: true, email: true } },
        refunds: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  /**
   * Find payment by appointment ID
   */
  async findByAppointmentId(appointmentId: string): Promise<PaymentWithRelations | null> {
    return this.prisma.payment.findUnique({
      where: { appointmentId },
      include: {
        appointment: {
          include: {
            slot: { select: { id: true, startTime: true, endTime: true } },
            patient: { select: { id: true, firstName: true, lastName: true, email: true } },
            doctor: { select: { id: true, firstName: true, lastName: true } },
          },
        },
        patient: { select: { id: true, firstName: true, lastName: true, email: true } },
        doctor: { select: { id: true, firstName: true, lastName: true, email: true } },
        refunds: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  /**
   * Find payment by external transaction ID
   */
  async findByExternalTransactionId(externalTransactionId: string): Promise<Payment | null> {
    return this.prisma.payment.findUnique({
      where: { externalTransactionId },
    });
  }

  /**
   * Create payment
   */
  async create(data: {
    appointmentId: string;
    patientId: string;
    doctorId: string;
    amount: number;
    currency?: string;
    paymentMethod?: PaymentMethod;
    paymentMethodDetails?: Prisma.InputJsonValue | null;
    notes?: string | null;
    status?: PaymentStatus;
  }): Promise<Payment> {
    return this.prisma.payment.create({
      data: {
        ...data,
        currency: data.currency ?? 'USD',
        paymentMethod: data.paymentMethod ?? PaymentMethod.OTHER,
        status: data.status ?? PaymentStatus.PENDING,
      },
    });
  }

  /**
   * Update payment
   */
  async update(id: string, data: Partial<Payment>): Promise<Payment> {
    return this.prisma.payment.update({
      where: { id },
      data,
    });
  }

  /**
   * Delete payment
   */
  async delete(id: string): Promise<void> {
    await this.prisma.payment.delete({ where: { id } });
  }

  /**
   * Find payments with filters and pagination
   */
  async findMany(
    filters: PaymentFilters,
    userId?: string,
    userType?: UserType
  ): Promise<PaginatedResponse<PaymentWithRelations>> {
    const {
      page,
      limit,
      status,
      paymentMethod,
      patientId,
      doctorId,
      dateFrom,
      dateTo,
      minAmount,
      maxAmount,
      sortBy,
      sortOrder,
    } = filters;
    const skip = (page - 1) * limit;

    const where: Prisma.PaymentWhereInput = {};

    // Apply user-based filtering
    if (userType === UserType.PATIENT && userId) {
      where.patientId = userId;
    } else if (userType === UserType.DOCTOR && userId) {
      where.doctorId = userId;
    } else if (userType === UserType.ADMIN || userType === UserType.STAFF) {
      // Admin/Staff can see all, apply additional filters
      if (patientId) where.patientId = patientId;
      if (doctorId) where.doctorId = doctorId;
    }

    if (status) where.status = status;
    if (paymentMethod) where.paymentMethod = paymentMethod;
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }
    if (minAmount !== undefined || maxAmount !== undefined) {
      where.amount = {};
      if (minAmount !== undefined) where.amount.gte = minAmount;
      if (maxAmount !== undefined) where.amount.lte = maxAmount;
    }

    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        skip,
        take: limit,
        where,
        include: {
          appointment: {
            include: {
              slot: { select: { id: true, startTime: true, endTime: true } },
              patient: { select: { id: true, firstName: true, lastName: true, email: true } },
              doctor: { select: { id: true, firstName: true, lastName: true } },
            },
          },
          patient: { select: { id: true, firstName: true, lastName: true, email: true } },
          doctor: { select: { id: true, firstName: true, lastName: true, email: true } },
          refunds: {
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: sortBy ? { [sortBy]: sortOrder || 'asc' } : { createdAt: 'desc' },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      data: payments,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get total refunded amount for a payment
   */
  async getTotalRefundedForPayment(paymentId: string): Promise<number> {
    const result = await this.prisma.refund.aggregate({
      where: {
        paymentId,
        status: RefundStatus.COMPLETED,
      },
      _sum: { amount: true },
    });
    return Number(result._sum.amount ?? 0);
  }
}

export class RefundRepository {
  constructor(private prisma: PrismaClient) {}

  /**
   * Find refund by ID with relations
   */
  async findById(id: string): Promise<RefundWithRelations | null> {
    return this.prisma.refund.findUnique({
      where: { id },
      include: {
        payment: true,
        appointment: {
          select: { id: true, status: true, consultationType: true },
        },
        processor: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });
  }

  /**
   * Find refunds by payment ID
   */
  async findByPaymentId(paymentId: string): Promise<Refund[]> {
    return this.prisma.refund.findMany({
      where: { paymentId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Find refunds by appointment ID
   */
  async findByAppointmentId(appointmentId: string): Promise<Refund[]> {
    return this.prisma.refund.findMany({
      where: { appointmentId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Create refund
   */
  async create(data: {
    paymentId: string;
    appointmentId: string;
    amount: number;
    reason: RefundReason;
    reasonNotes?: string | null;
    status?: RefundStatus;
    processedBy: string;
  }): Promise<Refund> {
    return this.prisma.refund.create({
      data: {
        ...data,
        status: data.status ?? RefundStatus.PENDING,
      },
    });
  }

  /**
   * Update refund
   */
  async update(id: string, data: Partial<Refund>): Promise<Refund> {
    return this.prisma.refund.update({
      where: { id },
      data,
    });
  }

  /**
   * Delete refund
   */
  async delete(id: string): Promise<void> {
    await this.prisma.refund.delete({ where: { id } });
  }

  /**
   * Find refunds with filters and pagination
   */
  async findMany(
    filters: RefundFilters,
    userId?: string,
    userType?: UserType
  ): Promise<PaginatedResponse<RefundWithRelations>> {
    const {
      page,
      limit,
      status,
      reason,
      paymentId,
      appointmentId,
      processedBy,
      dateFrom,
      dateTo,
      sortBy,
      sortOrder,
    } = filters;
    const skip = (page - 1) * limit;

    const where: Prisma.RefundWhereInput = {};

    // Admin/Staff can see all
    // For non-admin, we'd need to join through payments (simplified for now)
    if (userType && userType !== UserType.ADMIN && userType !== UserType.STAFF) {
      throw new Error('Only admin/staff can list refunds');
    }

    if (status) where.status = status;
    if (reason) where.reason = reason;
    if (paymentId) where.paymentId = paymentId;
    if (appointmentId) where.appointmentId = appointmentId;
    if (processedBy) where.processedBy = processedBy;
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }

    const [refunds, total] = await Promise.all([
      this.prisma.refund.findMany({
        skip,
        take: limit,
        where,
        include: {
          payment: true,
          appointment: { select: { id: true, status: true, consultationType: true } },
          processor: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: sortBy ? { [sortBy]: sortOrder || 'asc' } : { createdAt: 'desc' },
      }),
      this.prisma.refund.count({ where }),
    ]);

    return {
      data: refunds,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get total refunded amount for a payment (completed refunds only)
   */
  async getTotalRefundedForPayment(paymentId: string): Promise<number> {
    const result = await this.prisma.refund.aggregate({
      where: {
        paymentId,
        status: RefundStatus.COMPLETED,
      },
      _sum: { amount: true },
    });
    return Number(result._sum.amount ?? 0);
  }
}
