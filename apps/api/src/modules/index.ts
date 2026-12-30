/**
 * Modules Index
 * Exports all feature modules
 */

// Auth module exports
export type {
  AuthTokens,
  SessionUser,
  AuthResult,
  BetterAuthSignUpResult,
  BetterAuthSignInResult,
  BetterAuthSessionResult,
  RegisterInput,
  LoginInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  VerifyEmailInput,
  ChangePasswordInput,
} from './auth/types';

export {
  RegisterSchema,
  LoginSchema,
  ForgotPasswordSchema,
  ResetPasswordSchema,
  VerifyEmailSchema,
  ChangePasswordSchema,
  createValidationMiddleware as createAuthValidationMiddleware,
  validateRegister,
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
  validateVerifyEmail,
  validateChangePassword,
} from './auth/validators';

export { AuthService, createAuthService } from './auth/services/authService';
export { AuthController, createAuthController } from './auth/controllers/authController';
export { createAuthRoutes } from './auth/routes/authRoutes';

// Users module exports
export type {
  UserProfile,
  UserListItem,
  UserStats,
  UpdateProfileInput,
  PaginationParams as UsersPaginationParams,
} from './users/types';

export {
  UpdateProfileSchema,
  PaginationParamsSchema as UsersPaginationParamsSchema,
  createValidationMiddleware as createUserValidationMiddleware,
  createQueryValidationMiddleware as createUserQueryValidationMiddleware,
  validateUpdateProfile as validateUserUpdateProfile,
  validatePagination as validateUsersPagination,
} from './users/validators';

export { UserService, createUserService } from './users/services/userService';
export { UserController, createUserController } from './users/controllers/userController';
export { createUserRoutes } from './users/routes/userRoutes';

// Doctors module exports
export type {
  DoctorProfile,
  DoctorSearchResult,
  DoctorSchedule,
  DoctorSearchFilters,
  DoctorProfileCreateInput,
  DoctorProfileUpdateInput,
  DoctorProfileWithStats,
} from './doctors/types';

export {
  DoctorSearchFiltersSchema,
  DoctorProfileCreateSchema,
  DoctorProfileUpdateSchema,
  createValidationMiddleware as createDoctorValidationMiddleware,
  createQueryValidationMiddleware as createDoctorQueryValidationMiddleware,
  validateDoctorSearch,
  validateCreateProfile,
  validateUpdateProfile as validateDoctorUpdateProfile,
} from './doctors/validators';

export { DoctorService, createDoctorService } from './doctors/services/doctorService';
export { DoctorController, createDoctorController } from './doctors/controllers/doctorController';
export { createDoctorRoutes } from './doctors/routes/doctorRoutes';

// Schedules module exports
export type {
  ScheduleSlot,
  BulkSlotResult,
  SlotCreateInput,
  BulkSlotCreateInput,
  SlotUpdateInput,
  SlotStatus,
} from './schedules/types';

export {
  SlotCreateSchema,
  BulkSlotCreateSchema,
  SlotUpdateSchema,
  createValidationMiddleware as createScheduleValidationMiddleware,
  validateCreateSlot,
  validateCreateBulkSlots,
  validateUpdateSlot,
} from './schedules/validators';

export { ScheduleService, createScheduleService } from './schedules/services/scheduleService';
export {
  ScheduleController,
  createScheduleController,
} from './schedules/controllers/scheduleController';
export { createScheduleRoutes } from './schedules/routes/scheduleRoutes';

// Appointments module exports
export type {
  Appointment,
  DoctorStats,
  PatientStats,
  AppointmentCreateInput,
  AppointmentUpdateInput,
  AppointmentFilters,
  AppointmentStatus,
  PaymentStatus,
  ConsultationType,
  DoctorAppointmentFilters,
  DoctorDashboardStats,
} from './appointments/types';

export {
  AppointmentCreateSchema,
  AppointmentUpdateSchema,
  AppointmentFiltersSchema,
  DoctorAppointmentFiltersSchema,
  DoctorCancelAppointmentSchema,
  DoctorRescheduleAppointmentSchema,
  DoctorCheckInSchema,
  createValidationMiddleware as createAppointmentValidationMiddleware,
  createQueryValidationMiddleware as createAppointmentQueryValidationMiddleware,
  validateCreateAppointment,
  validateUpdateAppointment,
  validateAppointmentFilters,
  validateDoctorAppointmentFilters,
  validateDoctorCancelAppointment,
  validateDoctorRescheduleAppointment,
  validateDoctorCheckIn,
} from './appointments/validators';

export type {
  DoctorCancelAppointmentInput,
  DoctorRescheduleAppointmentInput,
  DoctorCheckInInput,
} from './appointments/validators';

export {
  AppointmentService,
  createAppointmentService,
} from './appointments/services/appointmentService';
export {
  AppointmentController,
  createAppointmentController,
} from './appointments/controllers/appointmentController';
export { createAppointmentRoutes } from './appointments/routes/appointmentRoutes';

// Patients module exports
export type {
  PatientDashboardStats,
  MedicalTimelineEntry,
  MedicalTimelineResponse,
  NextAppointment,
  UpcomingAppointmentDetail,
  CompletedAppointmentDetail,
  TimelineQuery,
  DoctorPatientListItem,
  DoctorPatientListResponse,
  DoctorPatientDetail,
} from './patients/types';

export {
  TimelineQuerySchema,
  DashboardStatsQuerySchema,
  DoctorPatientListQuerySchema,
  createValidationMiddleware as createPatientValidationMiddleware,
  validateTimelineQuery,
  validateDashboardStatsQuery,
  validateDoctorPatientListQuery,
} from './patients/validators';

export { PatientService, createPatientService } from './patients/services/patientService';
export {
  PatientController,
  createPatientController,
} from './patients/controllers/patientController';
export { createPatientRoutes } from './patients/routes/patientRoutes';

// Clinics module exports
export type {
  Clinic,
  ClinicListItem,
  ClinicStats,
  ClinicCreateInput,
  ClinicUpdateInput,
  ClinicFilters,
} from './clinics/types';

export {
  ClinicCreateSchema,
  ClinicUpdateSchema,
  ClinicFiltersSchema,
  createValidationMiddleware as createClinicValidationMiddleware,
  createQueryValidationMiddleware as createClinicQueryValidationMiddleware,
  validateClinicCreate,
  validateClinicUpdate,
  validateClinicFilters,
} from './clinics/validators';

export { ClinicService, createClinicService } from './clinics/services/clinicService';
export { ClinicController, createClinicController } from './clinics/controllers/clinicController';
export { createClinicRoutes } from './clinics/routes/clinicRoutes';

// Prescriptions module exports
export type {
  Prescription,
  PrescriptionCreateInput,
  PrescriptionUpdateInput,
} from './prescriptions/types';

export {
  PrescriptionCreateSchema,
  PrescriptionUpdateSchema,
  PaginationParamsSchema as PrescriptionsPaginationParamsSchema,
  createValidationMiddleware as createPrescriptionValidationMiddleware,
  createQueryValidationMiddleware as createPrescriptionQueryValidationMiddleware,
  validateCreatePrescription,
  validateUpdatePrescription,
  validatePagination as validatePrescriptionsPagination,
} from './prescriptions/validators';

export {
  PrescriptionService,
  createPrescriptionService,
} from './prescriptions/services/prescriptionService';
export {
  PrescriptionController,
  createPrescriptionController,
} from './prescriptions/controllers/prescriptionController';
export { createPrescriptionRoutes } from './prescriptions/routes/prescriptionRoutes';

// Payments module exports
export type {
  Payment,
  Refund,
  PaymentCreateInput,
  PaymentUpdateInput,
  PaymentFilters,
  RefundCreateInput,
  RefundUpdateInput,
  RefundFilters,
  BillingInfoResponse,
} from './payments/types';

export {
  PaymentCreateSchema,
  PaymentUpdateSchema,
  PaymentFiltersSchema,
  RefundCreateSchema,
  RefundUpdateSchema,
  RefundFiltersSchema,
  createValidationMiddleware as createPaymentValidationMiddleware,
  createQueryValidationMiddleware as createPaymentQueryValidationMiddleware,
  validateCreatePayment,
  validateUpdatePayment,
  validatePaymentFilters,
  validateCreateRefund,
  validateUpdateRefund,
  validateRefundFilters,
  validatePaymentStatusUpdate,
  validateRefundStatusUpdate,
} from './payments/validators';

export type { PaymentStatusUpdateInput, RefundStatusUpdateInput } from './payments/validators';

export { PaymentService, createPaymentService } from './payments/services/paymentService';
export {
  PaymentController,
  createPaymentController,
} from './payments/controllers/paymentController';
export { createPaymentRoutes } from './payments/routes/paymentRoutes';

// Module factory for creating all modules with dependency injection
import type { Repositories } from '../repositories';
import type { PrismaClient } from '@prisma/client';
import { createAuthModule } from './auth';
import { createUsersModule } from './users';
import { createDoctorsModule } from './doctors';
import { createSchedulesModule } from './schedules';
import { createAppointmentsModule } from './appointments';
import { createPrescriptionsModule } from './prescriptions';
import { createPatientsModule } from './patients';
import { createClinicsModule } from './clinics';
import { createPaymentsModule } from './payments';

export interface AllModules {
  auth: ReturnType<typeof createAuthModule>;
  users: ReturnType<typeof createUsersModule>;
  doctors: ReturnType<typeof createDoctorsModule>;
  schedules: ReturnType<typeof createSchedulesModule>;
  appointments: ReturnType<typeof createAppointmentsModule>;
  prescriptions: ReturnType<typeof createPrescriptionsModule>;
  patients: ReturnType<typeof createPatientsModule>;
  clinics: ReturnType<typeof createClinicsModule>;
  payments: ReturnType<typeof createPaymentsModule>;
}

export function createAllModules(repositories: Repositories, prisma: PrismaClient): AllModules {
  // Create payments module first (needed by appointments for payment creation on booking)
  const paymentsModule = createPaymentsModule(
    repositories.payment,
    repositories.refund,
    repositories.appointment,
    prisma
  );

  return {
    auth: createAuthModule(repositories.user),
    users: createUsersModule(repositories.user, prisma),
    doctors: createDoctorsModule(repositories.doctor),
    schedules: createSchedulesModule(repositories.schedule, prisma),
    appointments: createAppointmentsModule(
      repositories.appointment,
      repositories.schedule,
      prisma,
      paymentsModule.service
    ),
    prescriptions: createPrescriptionsModule(
      repositories.prescription,
      repositories.appointment,
      prisma
    ),
    patients: createPatientsModule(repositories.appointment, repositories.prescription, prisma),
    clinics: createClinicsModule(repositories.clinic, prisma),
    payments: paymentsModule,
  };
}
