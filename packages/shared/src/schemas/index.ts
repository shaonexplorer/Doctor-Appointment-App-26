/**
 * Shared Zod schemas for the Doctor Appointment App
 * Single source of truth for API contract validation
 * Types are inferred from these schemas
 */

import { z } from 'zod';
import {
  UserType,
  SlotStatus,
  AppointmentStatus,
  PaymentStatus,
  PaymentMethod,
  RefundReason,
  RefundStatus,
  Gender,
  ConsultationType,
  VALIDATION,
} from '../constants';

// Re-export Zod for convenience
export { z };

// Base schemas
export const IdSchema = z.string().cuid();
export const DateTimeSchema = z
  .string()
  .datetime({ offset: true })
  .transform((val) => new Date(val));
export const DateSchema = z
  .string()
  .date()
  .transform((val) => new Date(val));

// Pagination
export const PaginationParamsSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(1000).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
  search: z.string().optional(),
  userType: z.string().optional(),
});

export function PaginatedResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    data: z.array(itemSchema),
    meta: z.object({
      page: z.number().int().positive(),
      limit: z.number().int().positive(),
      total: z.number().int().nonnegative(),
      totalPages: z.number().int().nonnegative(),
    }),
  });
}

// User schemas
export const UserBaseSchema = z.object({
  email: z.string().email({ message: 'Invalid email address' }).toLowerCase(),
  firstName: z
    .string()
    .min(VALIDATION.NAME_MIN_LENGTH, { message: 'First name is required' })
    .max(VALIDATION.NAME_MAX_LENGTH, { message: 'First name is too long' })
    .trim(),
  lastName: z
    .string()
    .min(VALIDATION.NAME_MIN_LENGTH, { message: 'Last name is required' })
    .max(VALIDATION.NAME_MAX_LENGTH, { message: 'Last name is too long' })
    .trim(),
  phone: z
    .string()
    .max(VALIDATION.PHONE_MAX_LENGTH, { message: 'Phone number is too long' })
    .optional()
    .nullable(),
  userType: z.nativeEnum(UserType),
});

export const RegisterSchema = UserBaseSchema.extend({
  password: z
    .string()
    .min(VALIDATION.PASSWORD_MIN_LENGTH, {
      message: `Password must be at least ${VALIDATION.PASSWORD_MIN_LENGTH} characters`,
    })
    .max(VALIDATION.PASSWORD_MAX_LENGTH, { message: 'Password is too long' })
    .regex(/[A-Z]/, { message: 'Password must contain at least one uppercase letter' })
    .regex(/[a-z]/, { message: 'Password must contain at least one lowercase letter' })
    .regex(/[0-9]/, { message: 'Password must contain at least one number' })
    .regex(/[^A-Za-z0-9]/, { message: 'Password must contain at least one special character' }),
  // Doctor-specific fields
  specialty: z.string().optional(),
  designation: z.string().optional(),
  licenseNo: z.string().optional(),
  bio: z
    .string()
    .max(VALIDATION.BIO_MAX_LENGTH, { message: 'Bio is too long' })
    .optional()
    .nullable(),
  fee: z.number().positive().optional(),
  // Patient-specific fields
  // Transform empty strings to undefined to allow optional date fields for non-patient roles
  dob: z.preprocess(
    (val) => (val === '' ? undefined : val),
    z.string().date().optional().nullable()
  ),
  gender: z.nativeEnum(Gender).optional().nullable(),
  address: z
    .string()
    .max(VALIDATION.ADDRESS_MAX_LENGTH, { message: 'Address is too long' })
    .optional()
    .nullable(),
  emergencyContact: z
    .string()
    .max(VALIDATION.PHONE_MAX_LENGTH, { message: 'Emergency contact is too long' })
    .optional()
    .nullable(),
}).refine(
  (data) => {
    if (data.userType === UserType.DOCTOR) {
      return data.specialty && data.designation && data.licenseNo && data.fee !== undefined;
    }
    return true;
  },
  {
    message: 'Doctor registration requires specialty, designation, license number, and fee',
    path: ['specialty'],
  }
);

/**
 * Admin Create User Schema
 * Used by admins to create users without requiring a password upfront
 * Password is optional - if not provided, an invitation email will be sent
 */
export const CreateUserSchema = UserBaseSchema.extend({
  // Password is optional for admin-created users
  password: z
    .string()
    .min(VALIDATION.PASSWORD_MIN_LENGTH, {
      message: `Password must be at least ${VALIDATION.PASSWORD_MIN_LENGTH} characters`,
    })
    .max(VALIDATION.PASSWORD_MAX_LENGTH, { message: 'Password is too long' })
    .regex(/[A-Z]/, { message: 'Password must contain at least one uppercase letter' })
    .regex(/[a-z]/, { message: 'Password must contain at least one lowercase letter' })
    .regex(/[0-9]/, { message: 'Password must contain at least one number' })
    .regex(/[^A-Za-z0-9]/, { message: 'Password must contain at least one special character' })
    .optional()
    .or(z.literal('')),
  // Doctor-specific fields
  specialty: z.string().optional(),
  designation: z.string().optional(),
  licenseNo: z.string().optional(),
  bio: z
    .string()
    .max(VALIDATION.BIO_MAX_LENGTH, { message: 'Bio is too long' })
    .optional()
    .nullable(),
  fee: z.number().positive().optional(),
  // Patient-specific fields
  // Transform empty strings to undefined to allow optional date fields for non-patient roles
  dob: z.preprocess(
    (val) => (val === '' ? undefined : val),
    z.string().date().optional().nullable()
  ),
  gender: z.nativeEnum(Gender).optional().nullable(),
  address: z
    .string()
    .max(VALIDATION.ADDRESS_MAX_LENGTH, { message: 'Address is too long' })
    .optional()
    .nullable(),
  emergencyContact: z
    .string()
    .max(VALIDATION.PHONE_MAX_LENGTH, { message: 'Emergency contact is too long' })
    .optional()
    .nullable(),
}).refine(
  (data) => {
    if (data.userType === UserType.DOCTOR) {
      return data.specialty && data.designation && data.licenseNo && data.fee !== undefined;
    }
    return true;
  },
  {
    message: 'Doctor creation requires specialty, designation, license number, and fee',
    path: ['specialty'],
  }
);

export const LoginSchema = z.object({
  email: z.string().email({ message: 'Invalid email address' }).toLowerCase(),
  password: z.string().min(1, { message: 'Password is required' }),
});

export const ForgotPasswordSchema = z.object({
  email: z.string().email({ message: 'Invalid email address' }).toLowerCase(),
});

export const ResetPasswordSchema = z
  .object({
    token: z.string().min(1, { message: 'Reset token is required' }),
    password: z
      .string()
      .min(VALIDATION.PASSWORD_MIN_LENGTH, {
        message: `Password must be at least ${VALIDATION.PASSWORD_MIN_LENGTH} characters`,
      })
      .max(VALIDATION.PASSWORD_MAX_LENGTH, { message: 'Password is too long' })
      .regex(/[A-Z]/, { message: 'Password must contain at least one uppercase letter' })
      .regex(/[a-z]/, { message: 'Password must contain at least one lowercase letter' })
      .regex(/[0-9]/, { message: 'Password must contain at least one number' })
      .regex(/[^A-Za-z0-9]/, { message: 'Password must contain at least one special character' }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const VerifyEmailSchema = z.discriminatedUnion('method', [
  // Legacy token-based verification
  z.object({
    method: z.literal('token'),
    token: z.string().min(1, { message: 'Verification token is required' }),
  }),
  // New OTP-based verification
  z.object({
    method: z.literal('otp'),
    email: z.string().email({ message: 'Invalid email address' }),
    otp: z.string().length(6, { message: 'Verification code must be 6 digits' }),
  }),
]);

export const UpdateProfileSchema = z.object({
  firstName: z
    .string()
    .min(VALIDATION.NAME_MIN_LENGTH, { message: 'First name is required' })
    .max(VALIDATION.NAME_MAX_LENGTH, { message: 'First name is too long' })
    .trim()
    .optional(),
  lastName: z
    .string()
    .min(VALIDATION.NAME_MIN_LENGTH, { message: 'Last name is required' })
    .max(VALIDATION.NAME_MAX_LENGTH, { message: 'Last name is too long' })
    .trim()
    .optional(),
  phone: z
    .string()
    .max(VALIDATION.PHONE_MAX_LENGTH, { message: 'Phone number is too long' })
    .optional()
    .nullable(),
  // Patient fields
  // Transform empty strings to undefined to allow optional date fields
  dob: z.preprocess(
    (val) => (val === '' ? undefined : val),
    z.string().date().optional().nullable()
  ),
  gender: z.nativeEnum(Gender).optional().nullable(),
  address: z
    .string()
    .max(VALIDATION.ADDRESS_MAX_LENGTH, { message: 'Address is too long' })
    .optional()
    .nullable(),
  emergencyContact: z
    .string()
    .max(VALIDATION.PHONE_MAX_LENGTH, { message: 'Emergency contact is too long' })
    .optional()
    .nullable(),
  // Doctor fields
  specialty: z.string().optional(),
  designation: z.string().optional(),
  licenseNo: z.string().optional(),
  bio: z
    .string()
    .max(VALIDATION.BIO_MAX_LENGTH, { message: 'Bio is too long' })
    .optional()
    .nullable(),
  fee: z.number().positive().optional(),
});

// Doctor Profile schemas
export const DoctorProfileCreateSchema = z.object({
  specialty: z.string().min(1, { message: 'Specialty is required' }),
  designation: z.string().min(1, { message: 'Designation is required' }),
  licenseNo: z.string().min(1, { message: 'License number is required' }),
  bio: z
    .string()
    .max(VALIDATION.BIO_MAX_LENGTH, { message: 'Bio is too long' })
    .optional()
    .nullable(),
  fee: z.number().positive({ message: 'Fee must be positive' }),
});

export const DoctorProfileUpdateSchema = DoctorProfileCreateSchema.partial();

export const DoctorSearchFiltersSchema = z.object({
  specialty: z.string().optional(),
  search: z.string().optional(),
  minFee: z.coerce.number().positive().optional(),
  maxFee: z.coerce.number().positive().optional(),
  availableFrom: z.string().datetime({ offset: true }).optional(),
  availableTo: z.string().datetime({ offset: true }).optional(),
  consultationType: z.nativeEnum(ConsultationType).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(1000).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

// Schedule/Slot schemas
export const SlotCreateSchema = z
  .object({
    doctorId: z.string().cuid({ message: 'Invalid doctor ID' }),
    startTime: z.string().datetime({ offset: true, message: 'Invalid start time format' }),
    endTime: z.string().datetime({ offset: true, message: 'Invalid end time format' }),
    status: z.nativeEnum(SlotStatus).default(SlotStatus.AVAILABLE),
  })
  .refine(
    (data: { startTime: string; endTime: string }) =>
      new Date(data.startTime) < new Date(data.endTime),
    {
      message: 'Start time must be before end time',
      path: ['endTime'],
    }
  );

export const BulkSlotCreateSchema = z
  .object({
    doctorId: z.string().cuid({ message: 'Invalid doctor ID' }),
    startDate: z
      .string()
      .date()
      .refine((val) => !isNaN(Date.parse(val)), { message: 'Invalid start date format' }),
    endDate: z
      .string()
      .date()
      .refine((val) => !isNaN(Date.parse(val)), { message: 'Invalid end date format' }),
    startTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'Invalid start time format (HH:MM)' }),
    endTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'Invalid end time format (HH:MM)' }),
    slotDuration: z.number().int().positive().default(30),
    daysOfWeek: z
      .array(z.number().int().min(0).max(6))
      .min(1, { message: 'At least one day of week required' }),
  })
  .refine((data) => new Date(data.startDate) <= new Date(data.endDate), {
    message: 'Start date must be before or equal to end date',
    path: ['endDate'],
  });

export const SlotUpdateSchema = z
  .object({
    status: z.nativeEnum(SlotStatus).optional(),
    startTime: z.string().datetime({ offset: true }).optional(),
    endTime: z.string().datetime({ offset: true }).optional(),
  })
  .refine(
    (data: { startTime?: string; endTime?: string }) => {
      if (data.startTime && data.endTime) {
        return new Date(data.startTime) < new Date(data.endTime);
      }
      return true;
    },
    {
      message: 'Start time must be before end time',
      path: ['endTime'],
    }
  );

// Appointment schemas
export const AppointmentCreateSchema = z.object({
  slotId: z.string().min(1, { message: 'Slot ID is required' }),
  symptoms: z
    .string()
    .max(VALIDATION.NOTES_MAX_LENGTH, { message: 'Symptoms are too long' })
    .optional()
    .nullable(),
  notes: z
    .string()
    .max(VALIDATION.NOTES_MAX_LENGTH, { message: 'Notes are too long' })
    .optional()
    .nullable(),
  consultationType: z.nativeEnum(ConsultationType).default(ConsultationType.IN_PERSON),
  // Optional patientId for staff/admin booking on behalf of a patient
  // If not provided, defaults to the authenticated user's ID (for patients booking themselves)
  patientId: z.string().min(1, { message: 'Invalid patient ID' }).optional(),
});

export const AppointmentUpdateSchema = z.object({
  status: z.nativeEnum(AppointmentStatus).optional(),
  symptoms: z
    .string()
    .max(VALIDATION.NOTES_MAX_LENGTH, { message: 'Symptoms are too long' })
    .optional()
    .nullable(),
  notes: z
    .string()
    .max(VALIDATION.NOTES_MAX_LENGTH, { message: 'Notes are too long' })
    .optional()
    .nullable(),
  paymentStatus: z.nativeEnum(PaymentStatus).optional(),
  consultationType: z.nativeEnum(ConsultationType).optional(),
});

// Helper to accept both single value and array for status filter
const statusArrayOrSingle = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return undefined;
    if (Array.isArray(val)) return val;
    return [val];
  },
  z.array(z.nativeEnum(AppointmentStatus))
);

// Accepts ISO datetimes (with or without offset) as well as plain dates
// (YYYY-MM-DD) from <input type="date">; rejects clearly invalid strings.
const optionalDateFilter = z
  .string()
  .optional()
  .refine((val) => val === undefined || val === '' || !isNaN(new Date(val).getTime()), {
    message: 'Invalid date format',
  });

export const AppointmentFiltersSchema = z.object({
  status: statusArrayOrSingle.optional(),
  dateFrom: optionalDateFilter,
  dateTo: optionalDateFilter,
  doctorId: z.string().cuid().optional(),
  patientId: z.string().cuid().optional(),
  // Search across patient/doctor names and emails (applied server-side)
  search: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(1000).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

// Prescription schemas
export const MedicationSchema = z.object({
  name: z
    .string()
    .min(1, { message: 'Medication name is required' })
    .max(200, { message: 'Name is too long' }),
  dosage: z
    .string()
    .min(1, { message: 'Dosage is required' })
    .max(100, { message: 'Dosage is too long' }),
  frequency: z
    .string()
    .min(1, { message: 'Frequency is required' })
    .max(100, { message: 'Frequency is too long' }),
  duration: z
    .string()
    .min(1, { message: 'Duration is required' })
    .max(100, { message: 'Duration is too long' }),
  instructions: z.string().max(500, { message: 'Instructions are too long' }).optional().nullable(),
});

export const PrescriptionCreateSchema = z.object({
  appointmentId: z.string().cuid({ message: 'Invalid appointment ID' }),
  diagnosis: z
    .string()
    .min(1, { message: 'Diagnosis is required' })
    .max(2000, { message: 'Diagnosis is too long' }),
  medications: z.array(MedicationSchema).min(1, { message: 'At least one medication is required' }),
  tests: z
    .string()
    .max(VALIDATION.NOTES_MAX_LENGTH, { message: 'Tests are too long' })
    .optional()
    .nullable(),
  notes: z
    .string()
    .max(VALIDATION.NOTES_MAX_LENGTH, { message: 'Notes are too long' })
    .optional()
    .nullable(),
});

export const PrescriptionUpdateSchema = z.object({
  diagnosis: z
    .string()
    .min(1, { message: 'Diagnosis is required' })
    .max(2000, { message: 'Diagnosis is too long' })
    .optional(),
  medications: z
    .array(MedicationSchema)
    .min(1, { message: 'At least one medication is required' })
    .optional(),
  tests: z
    .string()
    .max(VALIDATION.NOTES_MAX_LENGTH, { message: 'Tests are too long' })
    .optional()
    .nullable(),
  notes: z
    .string()
    .max(VALIDATION.NOTES_MAX_LENGTH, { message: 'Notes are too long' })
    .optional()
    .nullable(),
  pdfUrl: z.string().url({ message: 'Invalid PDF URL' }).optional().nullable(),
});

// Payment schemas
export const PaymentCreateSchema = z.object({
  appointmentId: z.string().cuid({ message: 'Invalid appointment ID' }),
  patientId: z.string().cuid({ message: 'Invalid patient ID' }),
  doctorId: z.string().cuid({ message: 'Invalid doctor ID' }),
  amount: z.number().positive({ message: 'Amount must be positive' }),
  currency: z.string().default('USD'),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.OTHER),
  paymentMethodDetails: z.record(z.unknown()).optional().nullable(),
  notes: z.string().max(VALIDATION.NOTES_MAX_LENGTH).optional().nullable(),
});

export const PaymentUpdateSchema = z.object({
  status: z.nativeEnum(PaymentStatus).optional(),
  amountPaid: z.number().nonnegative().optional(),
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  paymentMethodDetails: z.record(z.unknown()).optional().nullable(),
  paidAt: z.string().datetime({ offset: true }).optional().nullable(),
  externalTransactionId: z.string().optional().nullable(),
  gatewayResponse: z.record(z.unknown()).optional().nullable(),
  notes: z.string().max(VALIDATION.NOTES_MAX_LENGTH).optional().nullable(),
});

export const PaymentFiltersSchema = z.object({
  status: z.nativeEnum(PaymentStatus).optional(),
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  patientId: z.string().cuid().optional(),
  doctorId: z.string().cuid().optional(),
  dateFrom: z.string().datetime({ offset: true }).optional(),
  dateTo: z.string().datetime({ offset: true }).optional(),
  minAmount: z.coerce.number().positive().optional(),
  maxAmount: z.coerce.number().positive().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(1000).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

// Refund schemas
export const RefundCreateSchema = z.object({
  paymentId: z.string().cuid({ message: 'Invalid payment ID' }),
  appointmentId: z.string().cuid({ message: 'Invalid appointment ID' }),
  amount: z.number().positive({ message: 'Refund amount must be positive' }),
  reason: z.nativeEnum(RefundReason),
  reasonNotes: z.string().max(VALIDATION.NOTES_MAX_LENGTH).optional().nullable(),
  processedBy: z.string().min(1, { message: 'Processed by is required' }),
});

export const RefundUpdateSchema = z.object({
  status: z.nativeEnum(RefundStatus).optional(),
  processedAt: z.string().datetime({ offset: true }).optional().nullable(),
  externalRefundId: z.string().optional().nullable(),
  gatewayResponse: z.record(z.unknown()).optional().nullable(),
});

export const RefundFiltersSchema = z.object({
  status: z.nativeEnum(RefundStatus).optional(),
  reason: z.nativeEnum(RefundReason).optional(),
  paymentId: z.string().cuid().optional(),
  appointmentId: z.string().cuid().optional(),
  processedBy: z.string().optional(),
  dateFrom: z.string().datetime({ offset: true }).optional(),
  dateTo: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(1000).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

// Billing info schema (for appointment billing details)
export const BillingInfoSchema = z.object({
  appointmentId: z.string().cuid(),
  patientId: z.string().cuid(),
  patientName: z.string(),
  patientEmail: z.string().email(),
  doctorId: z.string().cuid(),
  doctorName: z.string(),
  specialty: z.string(),
  consultationType: z.nativeEnum(ConsultationType),
  appointmentDate: z.string().datetime({ offset: true }),
  amount: z.number(),
  amountPaid: z.number(),
  amountRefunded: z.number(),
  paymentStatus: z.nativeEnum(PaymentStatus),
  paymentMethod: z.nativeEnum(PaymentMethod).nullable(),
  paymentMethodDetails: z.record(z.unknown()).nullable(),
  refunds: z.array(
    z.object({
      id: z.string().cuid(),
      amount: z.number(),
      reason: z.nativeEnum(RefundReason),
      status: z.nativeEnum(RefundStatus),
      processedAt: z.string().datetime({ offset: true }).nullable(),
    })
  ),
});

// API Response schemas
export const ApiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.record(z.unknown()).nullable(),
});

export const ApiMetaSchema = z.object({
  page: z.number().int().positive().optional(),
  limit: z.number().int().positive().optional(),
  total: z.number().int().nonnegative().optional(),
  totalPages: z.number().int().nonnegative().optional(),
});

export function ApiResponseSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    success: z.boolean(),
    data: dataSchema.nullable(),
    error: ApiErrorSchema.nullable(),
    meta: ApiMetaSchema.nullable(),
  });
}

// Auth tokens
export const AuthTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});

// JWT Payload (for verification)
export const JWTPayloadSchema = z.object({
  sub: z.string(),
  email: z.string().email(),
  userType: z.nativeEnum(UserType),
  iat: z.number(),
  exp: z.number(),
  iss: z.string(),
  aud: z.string(),
});

// Change password
export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { message: 'Current password is required' }),
    newPassword: z
      .string()
      .min(VALIDATION.PASSWORD_MIN_LENGTH, {
        message: `Password must be at least ${VALIDATION.PASSWORD_MIN_LENGTH} characters`,
      })
      .max(VALIDATION.PASSWORD_MAX_LENGTH, { message: 'Password is too long' })
      .regex(/[A-Z]/, { message: 'Password must contain at least one uppercase letter' })
      .regex(/[a-z]/, { message: 'Password must contain at least one lowercase letter' })
      .regex(/[0-9]/, { message: 'Password must contain at least one number' })
      .regex(/[^A-Za-z0-9]/, { message: 'Password must contain at least one special character' }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

// Type exports (inferred from schemas)
export type RegisterInput = z.infer<typeof RegisterSchema>;
export type CreateUserInput = z.infer<typeof CreateUserSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;
export type VerifyEmailInput = z.infer<typeof VerifyEmailSchema>;
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

export type DoctorProfileCreateInput = z.infer<typeof DoctorProfileCreateSchema>;
export type DoctorProfileUpdateInput = z.infer<typeof DoctorProfileUpdateSchema>;
export type DoctorSearchFilters = z.infer<typeof DoctorSearchFiltersSchema>;

export type SlotCreateInput = z.infer<typeof SlotCreateSchema>;
export type BulkSlotCreateInput = z.infer<typeof BulkSlotCreateSchema>;
export type SlotUpdateInput = z.infer<typeof SlotUpdateSchema>;

export type AppointmentCreateInput = z.infer<typeof AppointmentCreateSchema>;
export type AppointmentUpdateInput = z.infer<typeof AppointmentUpdateSchema>;
export type AppointmentFilters = z.infer<typeof AppointmentFiltersSchema>;

export type MedicationInput = z.infer<typeof MedicationSchema>;
export type PrescriptionCreateInput = z.infer<typeof PrescriptionCreateSchema>;
export type PrescriptionUpdateInput = z.infer<typeof PrescriptionUpdateSchema>;

// Payment types
export type PaymentCreateInput = z.infer<typeof PaymentCreateSchema>;
export type PaymentUpdateInput = z.infer<typeof PaymentUpdateSchema>;
export type PaymentFilters = z.infer<typeof PaymentFiltersSchema>;

// Refund types
export type RefundCreateInput = z.infer<typeof RefundCreateSchema>;
export type RefundUpdateInput = z.infer<typeof RefundUpdateSchema>;
export type RefundFilters = z.infer<typeof RefundFiltersSchema>;

// Billing info type
export type BillingInfo = z.infer<typeof BillingInfoSchema>;

export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;
export type PaginationParams = z.infer<typeof PaginationParamsSchema>;

// PaginatedResponse and ApiResponse types (matching the structure from utils)
export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: ApiError | null;
  meta: ApiMeta | null;
}

export type JWTPayload = z.infer<typeof JWTPayloadSchema>;
export type AuthTokens = z.infer<typeof AuthTokensSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
export type ApiMeta = z.infer<typeof ApiMetaSchema>;
