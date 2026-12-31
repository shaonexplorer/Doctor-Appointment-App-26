/**
 * Appointment Repository
 * Data access layer for Appointment operations
 */

import type { PrismaClient, Appointment, PaymentStatus, ConsultationType } from '@prisma/client';
import { AppointmentStatus, UserType } from '@prisma/client';
import type { AppointmentFilters, PaginatedResponse } from '@doctor-appointment-app/shared';
import type { Prisma } from '@prisma/client';

export interface AppointmentWithRelations extends Omit<
  Appointment,
  'patient' | 'doctor' | 'slot' | 'prescriptions'
> {
  patient: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    userType: UserType;
  };
  doctor: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    userType: UserType;
  };
  slot: {
    id: string;
    startTime: Date;
    endTime: Date;
    status: string;
  };
  prescriptions: Array<{
    id: string;
    diagnosis: string;
    createdAt: Date;
  }>;
}

export class AppointmentRepository {
  constructor(private prisma: PrismaClient) {}

  /**
   * Build Prisma orderBy object from sortBy string (supports dot notation for relations)
   */
  private buildOrderBy(
    sortBy: string,
    sortOrder: 'asc' | 'desc'
  ): Prisma.AppointmentOrderByWithRelationInput {
    const parts = sortBy.split('.');
    if (parts.length === 1) {
      // Direct field on Appointment
      return { [parts[0]]: sortOrder } as Prisma.AppointmentOrderByWithRelationInput;
    }
    if (parts.length === 2) {
      // Relation field (e.g., slot.startTime, patient.firstName)
      const [relation, field] = parts;
      return { [relation]: { [field]: sortOrder } } as Prisma.AppointmentOrderByWithRelationInput;
    }
    // Fallback to createdAt for invalid sortBy
    return { createdAt: 'desc' };
  }

  /**
   * Find appointment by ID with relations
   */
  async findById(id: string): Promise<AppointmentWithRelations | null> {
    return this.prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            userType: true,
          },
        },
        doctor: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            userType: true,
          },
        },
        slot: {
          select: {
            id: true,
            startTime: true,
            endTime: true,
            status: true,
          },
        },
        prescriptions: {
          select: {
            id: true,
            diagnosis: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  /**
   * Create appointment
   */
  async create(data: {
    patientId: string;
    doctorId: string;
    slotId: string;
    symptoms?: string | null;
    notes?: string | null;
    consultationType: ConsultationType;
    status?: AppointmentStatus;
    paymentStatus?: PaymentStatus;
  }): Promise<Appointment> {
    return this.prisma.appointment.create({
      data,
    });
  }

  /**
   * Update appointment
   */
  async update(id: string, data: Partial<Appointment>): Promise<Appointment> {
    return this.prisma.appointment.update({
      where: { id },
      data,
    });
  }

  /**
   * Delete appointment
   */
  async delete(id: string): Promise<void> {
    await this.prisma.appointment.delete({ where: { id } });
  }

  /**
   * Find appointments with filters and pagination
   */
  async findMany(
    filters: AppointmentFilters,
    userId?: string,
    userType?: UserType
  ): Promise<PaginatedResponse<AppointmentWithRelations>> {
    const {
      page,
      limit,
      status,
      dateFrom,
      dateTo,
      doctorId,
      patientId,
      search,
      sortBy,
      sortOrder,
    } = filters;
    const skip = (page - 1) * limit;

    const conditions: Prisma.AppointmentWhereInput[] = [];

    // Apply user-based filtering
    if (userType === UserType.PATIENT && userId) {
      conditions.push({ patientId: userId });
    } else if (userType === UserType.DOCTOR && userId) {
      conditions.push({ doctorId: userId });
    } else if (userType === UserType.ADMIN || userType === UserType.STAFF) {
      // Admin/Staff can see all, apply additional filters
      if (doctorId) conditions.push({ doctorId });
      if (patientId) conditions.push({ patientId });
    }

    if (status && status.length > 0) {
      conditions.push({ status: { in: status } });
    }
    if (dateFrom || dateTo) {
      const createdAt: Record<string, Date> = {};
      if (dateFrom) createdAt.gte = new Date(dateFrom);
      if (dateTo) createdAt.lte = new Date(dateTo);
      conditions.push({ createdAt });
    }
    if (search) {
      conditions.push({
        OR: [
          { patient: { firstName: { contains: search, mode: 'insensitive' } } },
          { patient: { lastName: { contains: search, mode: 'insensitive' } } },
          { patient: { email: { contains: search, mode: 'insensitive' } } },
          { doctor: { firstName: { contains: search, mode: 'insensitive' } } },
          { doctor: { lastName: { contains: search, mode: 'insensitive' } } },
          { doctor: { email: { contains: search, mode: 'insensitive' } } },
        ],
      });
    }

    const where: Prisma.AppointmentWhereInput =
      conditions.length > 0 ? ({ AND: conditions } as Prisma.AppointmentWhereInput) : {};

    const [appointments, total] = await Promise.all([
      this.prisma.appointment.findMany({
        skip,
        take: limit,
        where,
        include: {
          patient: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              phone: true,
              userType: true,
            },
          },
          doctor: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              phone: true,
              userType: true,
              doctorProfile: {
                select: {
                  specialty: true,
                  designation: true,
                  fee: true,
                },
              },
            },
          },
          slot: {
            select: {
              id: true,
              startTime: true,
              endTime: true,
              status: true,
            },
          },
          prescriptions: {
            select: {
              id: true,
              diagnosis: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
          },
          payment: {
            select: {
              id: true,
            },
          },
        },
        orderBy: sortBy ? this.buildOrderBy(sortBy, sortOrder || 'asc') : { createdAt: 'desc' },
      }),
      this.prisma.appointment.count({ where }),
    ]);

    return {
      data: appointments.map((appt) => {
        const doctorProfile = appt.doctor?.doctorProfile;
        return {
          ...appt,
          // Expose the doctor's profile (and fee) at the top level so the payments/
          // billing UI can render the bill amount. Mirrors the pattern used by
          // getUpcomingWithDetails / getCompletedWithPrescriptions / findManyForTimeline.
          // Prisma returns `fee` as a Decimal; coerce to a plain number so the
          // frontend can format it as currency.
          doctorProfile: doctorProfile
            ? {
                specialty: doctorProfile.specialty,
                designation: doctorProfile.designation,
                fee: Number(doctorProfile.fee),
              }
            : null,
          // Expose the payment record ID so the billing UI can update payment
          // status via PATCH /api/payments/:id/status (payments have their own
          // IDs separate from appointments).
          paymentId: appt.payment?.id ?? null,
        };
      }),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get appointment by slot ID
   */
  async findBySlotId(slotId: string): Promise<Appointment | null> {
    return this.prisma.appointment.findUnique({
      where: { slotId },
    });
  }

  /**
   * Count appointments for a doctor
   */
  async countByDoctor(doctorId: string, status?: AppointmentStatus[]): Promise<number> {
    return this.prisma.appointment.count({
      where: {
        doctorId,
        ...(status ? { status: { in: status } } : {}),
      },
    });
  }

  /**
   * Count appointments for a patient
   */
  async countByPatient(patientId: string, status?: AppointmentStatus[]): Promise<number> {
    return this.prisma.appointment.count({
      where: {
        patientId,
        ...(status ? { status: { in: status } } : {}),
      },
    });
  }

  /**
   * Get upcoming appointments for a user
   */
  async getUpcoming(
    userId: string,
    userType: UserType,
    limit: number = 5
  ): Promise<
    Array<{
      id: string;
      patientId: string;
      doctorId: string;
      slotId: string;
      status: AppointmentStatus;
      symptoms: string | null;
      notes: string | null;
      paymentStatus: PaymentStatus;
      consultationType: ConsultationType;
      createdAt: Date;
      updatedAt: Date;
      patient: { id: string; firstName: string; lastName: string };
      doctor: { id: string; firstName: string; lastName: string };
      slot: { id: string; startTime: Date; endTime: Date };
    }>
  > {
    const where: Prisma.AppointmentWhereInput = {
      status: { in: [AppointmentStatus.SCHEDULED] },
      slot: {
        startTime: { gte: new Date() },
      },
    };

    if (userType === UserType.PATIENT) {
      where.patientId = userId;
    } else if (userType === UserType.DOCTOR) {
      where.doctorId = userId;
    }

    return this.prisma.appointment.findMany({
      where,
      include: {
        patient: {
          select: { id: true, firstName: true, lastName: true },
        },
        doctor: {
          select: { id: true, firstName: true, lastName: true },
        },
        slot: {
          select: { id: true, startTime: true, endTime: true },
        },
      },
      orderBy: { slot: { startTime: 'asc' } },
      take: limit,
    });
  }

  /**
   * Get appointment statistics for a doctor
   */
  async getDoctorStats(doctorId: string): Promise<{
    total: number;
    scheduled: number;
    completed: number;
    cancelled: number;
    noShow: number;
  }> {
    const [total, scheduled, completed, cancelled, noShow] = await Promise.all([
      this.prisma.appointment.count({ where: { doctorId } }),
      this.prisma.appointment.count({ where: { doctorId, status: AppointmentStatus.SCHEDULED } }),
      this.prisma.appointment.count({ where: { doctorId, status: AppointmentStatus.COMPLETED } }),
      this.prisma.appointment.count({ where: { doctorId, status: AppointmentStatus.CANCELLED } }),
      this.prisma.appointment.count({ where: { doctorId, status: AppointmentStatus.NO_SHOW } }),
    ]);

    return { total, scheduled, completed, cancelled, noShow };
  }

  /**
   * Get appointment statistics for a patient
   */
  async getPatientStats(patientId: string): Promise<{
    total: number;
    scheduled: number;
    completed: number;
    cancelled: number;
    noShow: number;
  }> {
    const [total, scheduled, completed, cancelled, noShow] = await Promise.all([
      this.prisma.appointment.count({ where: { patientId } }),
      this.prisma.appointment.count({ where: { patientId, status: AppointmentStatus.SCHEDULED } }),
      this.prisma.appointment.count({ where: { patientId, status: AppointmentStatus.COMPLETED } }),
      this.prisma.appointment.count({ where: { patientId, status: AppointmentStatus.CANCELLED } }),
      this.prisma.appointment.count({ where: { patientId, status: AppointmentStatus.NO_SHOW } }),
    ]);

    return { total, scheduled, completed, cancelled, noShow };
  }

  /**
   * Get upcoming appointments with full details for timeline
   */
  async getUpcomingWithDetails(
    patientId: string,
    limit: number = 10
  ): Promise<
    Array<{
      id: string;
      status: AppointmentStatus;
      symptoms: string | null;
      notes: string | null;
      consultationType: ConsultationType;
      paymentStatus: PaymentStatus;
      createdAt: Date;
      slot: { id: string; startTime: Date; endTime: Date };
      doctor: { id: string; firstName: string; lastName: string; email: string };
      doctorProfile: {
        specialty: string;
        clinic?: string;
        designation: string;
        fee: number;
      } | null;
    }>
  > {
    const appointments = await this.prisma.appointment.findMany({
      where: {
        patientId,
        status: { in: [AppointmentStatus.SCHEDULED] },
        slot: {
          startTime: { gte: new Date() },
        },
      },
      include: {
        slot: { select: { id: true, startTime: true, endTime: true } },
        doctor: {
          include: {
            doctorProfile: { select: { specialty: true, designation: true, fee: true } },
          },
        },
      },
      orderBy: { slot: { startTime: 'asc' } },
      take: limit,
    });

    // Transform to include doctorProfile at top level, select only needed doctor fields
    return appointments.map((appt) => ({
      ...appt,
      doctor: appt.doctor
        ? {
            id: appt.doctor.id,
            firstName: appt.doctor.firstName,
            lastName: appt.doctor.lastName,
            email: appt.doctor.email,
          }
        : null,
      doctorProfile: appt.doctor?.doctorProfile || null,
    }));
  }

  /**
   * Get completed appointments with prescription links
   */
  async getCompletedWithPrescriptions(
    patientId: string,
    limit: number = 10
  ): Promise<
    Array<{
      id: string;
      status: AppointmentStatus;
      symptoms: string | null;
      notes: string | null;
      consultationType: ConsultationType;
      paymentStatus: PaymentStatus;
      createdAt: Date;
      completedAt: Date | null;
      slot: { id: string; startTime: Date; endTime: Date };
      doctor: { id: string; firstName: string; lastName: string; email: string };
      doctorProfile: {
        specialty: string;
        clinic?: string;
        designation: string;
        fee: number;
      } | null;
      prescriptions: Array<{ id: string; diagnosis: string; createdAt: Date }>;
    }>
  > {
    const appointments = await this.prisma.appointment.findMany({
      where: {
        patientId,
        status: AppointmentStatus.COMPLETED,
      },
      include: {
        slot: { select: { id: true, startTime: true, endTime: true } },
        doctor: {
          include: {
            doctorProfile: { select: { specialty: true, designation: true, fee: true } },
          },
        },
        prescriptions: {
          select: { id: true, diagnosis: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { slot: { startTime: 'desc' } },
      take: limit,
    });

    // Transform to include doctorProfile at top level, select only needed doctor fields
    return appointments.map((appt) => ({
      ...appt,
      doctor: appt.doctor
        ? {
            id: appt.doctor.id,
            firstName: appt.doctor.firstName,
            lastName: appt.doctor.lastName,
            email: appt.doctor.email,
          }
        : null,
      doctorProfile: appt.doctor?.doctorProfile || null,
    }));
  }

  /**
   * Find appointments for timeline (with minimal includes)
   */
  async findManyForTimeline(
    patientId: string,
    whereClause: Prisma.AppointmentWhereInput = {}
  ): Promise<
    Array<{
      id: string;
      status: AppointmentStatus;
      symptoms: string | null;
      notes: string | null;
      consultationType: ConsultationType;
      createdAt: Date;
      slot: { id: string; startTime: Date; endTime: Date };
      doctor: { id: string; firstName: string; lastName: string; email: string };
      doctorProfile: {
        specialty: string;
        clinic?: string;
        designation: string;
        fee: number;
      } | null;
    }>
  > {
    const appointments = await this.prisma.appointment.findMany({
      where: { patientId, ...whereClause },
      include: {
        slot: { select: { id: true, startTime: true, endTime: true } },
        doctor: {
          include: {
            doctorProfile: { select: { specialty: true, designation: true, fee: true } },
          },
        },
      },
      orderBy: { slot: { startTime: 'desc' } },
    });

    // Transform to include doctorProfile at top level, select only needed doctor fields
    return appointments.map((appt) => ({
      ...appt,
      doctor: appt.doctor
        ? {
            id: appt.doctor.id,
            firstName: appt.doctor.firstName,
            lastName: appt.doctor.lastName,
            email: appt.doctor.email,
          }
        : null,
      doctorProfile: appt.doctor?.doctorProfile || null,
    }));
  }
}
