/**
 * Payments Module Routes
 * Defines all payment and refund endpoints
 */

import { Router } from 'express';
import type { PaymentController } from '../controllers/paymentController';
import { requireAuth, requireRole } from '../../../shared/middleware/auth';
import { UserType } from '@doctor-appointment-app/shared';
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
  router.get('/', validatePaymentFilters, paymentController.listPayments);

  // Get billing info for appointment (accessible by patient, doctor, admin, staff)
  router.get('/appointment/:appointmentId/billing', paymentController.getBillingInfo);

  // Get payment by appointment ID (accessible by patient, doctor, admin, staff)
  router.get('/appointment/:appointmentId', paymentController.getPaymentByAppointment);

  // Get payment by ID
  router.get('/:id', paymentController.getPayment);

  // Create payment (internal use - typically called from appointment booking)
  router.post('/', auditPayment, validateCreatePayment, paymentController.createPayment);

  // Update payment (Admin/Staff only)
  router.patch(
    '/:id',
    adminStaffMiddleware,
    auditPayment,
    validateUpdatePayment,
    paymentController.updatePayment
  );

  // Update payment status (Admin/Staff only - simplified)
  router.patch(
    '/:id/status',
    adminStaffMiddleware,
    auditPayment,
    validatePaymentStatusUpdate,
    paymentController.updatePaymentStatus
  );

  // ==================== REFUND ENDPOINTS ====================

  // List refunds (Admin/Staff only)
  router.get(
    '/refunds',
    adminStaffMiddleware,
    validateRefundFilters,
    paymentController.listRefunds
  );

  // Get refund by ID
  router.get('/refunds/:id', paymentController.getRefund);

  // Initiate refund (Admin/Staff only)
  router.post(
    '/refunds',
    adminStaffMiddleware,
    auditRefund,
    validateCreateRefund,
    paymentController.createRefund
  );

  // Update refund (Admin/Staff only)
  router.patch(
    '/refunds/:id',
    adminStaffMiddleware,
    auditRefund,
    validateUpdateRefund,
    paymentController.updateRefund
  );

  // Process refund (Admin/Staff only - simplified)
  router.patch(
    '/refunds/:id/process',
    adminStaffMiddleware,
    auditRefund,
    validateRefundStatusUpdate,
    paymentController.processRefund
  );

  return router;
}
