/**
 * Payments Module Routes
 * Defines all payment and refund endpoints
 */

import { Router } from 'express';
import type { PaymentController } from '../controllers/paymentController';
import { requireAuth, requireRole } from '../../../shared/middleware/auth';
import { UserType } from '@doctor-appointment-app/shared';
import { asyncHandler } from '../../../shared/utils';
import { createAuditLogger } from '../../../shared/middleware/auditLogger';
import {
  validateCreatePayment,
  validateUpdatePayment,
  validatePaymentFilters,
  validateCreateRefund,
  validateUpdateRefund,
  validateRefundFilters,
  validatePaymentStatusUpdate,
  validateRefundStatusUpdate,
} from '../validators';

export function createPaymentRoutes(paymentController: PaymentController): Router {
  const router = Router();

  // All payment routes require authentication
  router.use(requireAuth);

  // Middleware for admin/staff only operations
  const adminStaffMiddleware = requireRole(UserType.ADMIN, UserType.STAFF);

  // Audit log middleware
  const auditPayment = createAuditLogger({
    action: 'PAYMENT',
    resource: 'payment',
    resourceIdParam: ':id',
    isPHI: true,
  });
  const auditRefund = createAuditLogger({
    action: 'REFUND',
    resource: 'refund',
    resourceIdParam: ':id',
    isPHI: true,
  });

  // ==================== PAYMENT ENDPOINTS ====================

  // List payments (Admin/Staff see all, Patient/Doctor see own)
  router.get('/', validatePaymentFilters, asyncHandler(paymentController.listPayments));

  // Get billing info for appointment (accessible by patient, doctor, admin, staff)
  router.get('/appointment/:appointmentId/billing', asyncHandler(paymentController.getBillingInfo));

  // Get payment by appointment ID (accessible by patient, doctor, admin, staff)
  router.get(
    '/appointment/:appointmentId',
    asyncHandler(paymentController.getPaymentByAppointment)
  );

  // Get payment by ID
  router.get('/:id', asyncHandler(paymentController.getPayment));

  // Create payment (internal use - typically called from appointment booking)
  router.post(
    '/',
    auditPayment,
    validateCreatePayment,
    asyncHandler(paymentController.createPayment)
  );

  // Update payment (Admin/Staff only)
  router.patch(
    '/:id',
    adminStaffMiddleware,
    auditPayment,
    validateUpdatePayment,
    asyncHandler(paymentController.updatePayment)
  );

  // Update payment status (Admin/Staff only - simplified)
  router.patch(
    '/:id/status',
    adminStaffMiddleware,
    auditPayment,
    validatePaymentStatusUpdate,
    asyncHandler(paymentController.updatePaymentStatus)
  );

  // ==================== REFUND ENDPOINTS ====================

  // List refunds (Admin/Staff only)
  router.get(
    '/refunds',
    adminStaffMiddleware,
    validateRefundFilters,
    asyncHandler(paymentController.listRefunds)
  );

  // Get refund by ID
  router.get('/refunds/:id', asyncHandler(paymentController.getRefund));

  // Initiate refund (Admin/Staff only)
  router.post(
    '/refunds',
    adminStaffMiddleware,
    auditRefund,
    validateCreateRefund,
    asyncHandler(paymentController.createRefund)
  );

  // Update refund (Admin/Staff only)
  router.patch(
    '/refunds/:id',
    adminStaffMiddleware,
    auditRefund,
    validateUpdateRefund,
    asyncHandler(paymentController.updateRefund)
  );

  // Process refund (Admin/Staff only - simplified)
  router.patch(
    '/refunds/:id/process',
    adminStaffMiddleware,
    auditRefund,
    validateRefundStatusUpdate,
    asyncHandler(paymentController.processRefund)
  );

  return router;
}
