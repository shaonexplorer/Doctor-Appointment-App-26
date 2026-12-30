/**
 * Payments Module Validators
 * Validation schemas for payments module
 */

import { z } from 'zod';
import type { ZodTypeAny } from 'zod';
import type { Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from '../../../shared/middleware/auth';
import {
  PaymentCreateSchema,
  PaymentUpdateSchema,
  PaymentFiltersSchema,
  RefundCreateSchema,
  RefundUpdateSchema,
  RefundFiltersSchema,
  BillingInfoSchema,
  PaymentStatus,
  PaymentMethod,
  RefundStatus,
} from '@doctor-appointment-app/shared';
import type {
  PaymentCreateInput,
  PaymentUpdateInput,
  PaymentFilters,
  RefundCreateInput,
  RefundUpdateInput,
  RefundFilters,
  BillingInfo,
} from '@doctor-appointment-app/shared';

// Re-export shared schemas
export {
  PaymentCreateSchema,
  PaymentUpdateSchema,
  PaymentFiltersSchema,
  RefundCreateSchema,
  RefundUpdateSchema,
  RefundFiltersSchema,
  BillingInfoSchema,
};

export type {
  PaymentCreateInput,
  PaymentUpdateInput,
  PaymentFilters,
  RefundCreateInput,
  RefundUpdateInput,
  RefundFilters,
  BillingInfo,
};

// Module-specific validation helpers
export const paymentValidators = {
  create: PaymentCreateSchema,
  update: PaymentUpdateSchema,
  filters: PaymentFiltersSchema,
  refundCreate: RefundCreateSchema,
  refundUpdate: RefundUpdateSchema,
  refundFilters: RefundFiltersSchema,
} as const;

// Validation middleware factory
export function createValidationMiddleware<T extends ZodTypeAny>(schema: T) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const parseResult = schema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: parseResult.error.flatten().fieldErrors,
        },
        meta: null,
      });
    }
    req.validatedData = parseResult.data;
    next();
  };
}

// Query validation middleware factory
export function createQueryValidationMiddleware<T extends ZodTypeAny>(schema: T) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const parseResult = schema.safeParse(req.query);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid query parameters',
          details: parseResult.error.flatten().fieldErrors,
        },
        meta: null,
      });
    }
    req.validatedQuery = parseResult.data;
    next();
  };
}

// Typed validation middlewares
export const validateCreatePayment = createValidationMiddleware(PaymentCreateSchema);
export const validateUpdatePayment = createValidationMiddleware(PaymentUpdateSchema);
export const validatePaymentFilters = createQueryValidationMiddleware(PaymentFiltersSchema);
export const validateCreateRefund = createValidationMiddleware(RefundCreateSchema);
export const validateUpdateRefund = createValidationMiddleware(RefundUpdateSchema);
export const validateRefundFilters = createQueryValidationMiddleware(RefundFiltersSchema);

// Payment status update schema (for staff/admin)
export const PaymentStatusUpdateSchema = z.object({
  status: z.nativeEnum(PaymentStatus),
  amountPaid: z.number().nonnegative().optional(),
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  paymentMethodDetails: z.record(z.unknown()).optional().nullable(),
  externalTransactionId: z.string().optional().nullable(),
  gatewayResponse: z.record(z.unknown()).optional().nullable(),
  notes: z.string().max(5000).optional().nullable(),
});

export type PaymentStatusUpdateInput = z.infer<typeof PaymentStatusUpdateSchema>;
export const validatePaymentStatusUpdate = createValidationMiddleware(PaymentStatusUpdateSchema);

// Refund status update schema (for staff/admin)
export const RefundStatusUpdateSchema = z.object({
  status: z.nativeEnum(RefundStatus),
  processedAt: z.string().datetime({ offset: true }).optional().nullable(),
  externalRefundId: z.string().optional().nullable(),
  gatewayResponse: z.record(z.unknown()).optional().nullable(),
});

export type RefundStatusUpdateInput = z.infer<typeof RefundStatusUpdateSchema>;
export const validateRefundStatusUpdate = createValidationMiddleware(RefundStatusUpdateSchema);
