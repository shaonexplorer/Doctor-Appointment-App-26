/**
 * Payment Controller
 * HTTP handlers for payment and refund endpoints
 */

import type { Response } from 'express';
import type { AuthenticatedRequest } from '../../../shared/middleware/auth';
import { asyncHandler } from '../../../shared/utils';
import type { PaymentService } from '../services/paymentService';

export class PaymentController {
  constructor(private paymentService: PaymentService) {}

  /**
   * List payments with filters and pagination
   * GET /api/payments
   */
  listPayments = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const filters = req.validatedQuery as {
      page?: number;
      limit?: number;
      status?: string;
      paymentMethod?: string;
      patientId?: string;
      doctorId?: string;
      dateFrom?: string;
      dateTo?: string;
      minAmount?: number;
      maxAmount?: number;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    };

    const userId = req.user!.id;
    const userType = req.user!.userType;

    const result = await this.paymentService.listPayments(filters, userId, userType);

    res.json({
      success: true,
      data: result.data,
      error: null,
      meta: result.meta,
    });
  });

  /**
   * Get payment by ID
   * GET /api/payments/:id
   */
  getPayment = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.id;
    const userType = req.user!.userType;

    const payment = await this.paymentService.getPayment(id, userId, userType);

    res.json({
      success: true,
      data: payment,
      error: null,
      meta: null,
    });
  });

  /**
   * Get payment by appointment ID
   * GET /api/payments/appointment/:appointmentId
   */
  getPaymentByAppointment = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { appointmentId } = req.params;
    const userId = req.user!.id;
    const userType = req.user!.userType;

    const payment = await this.paymentService.getPaymentByAppointmentId(
      appointmentId,
      userId,
      userType
    );

    res.json({
      success: true,
      data: payment,
      error: null,
      meta: null,
    });
  });

  /**
   * Create payment (internal use - called from appointment booking)
   * POST /api/payments
   */
  createPayment = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = req.validatedData as {
      appointmentId: string;
      patientId: string;
      doctorId: string;
      amount: number;
      currency?: string;
      paymentMethod?: string;
      paymentMethodDetails?: Record<string, unknown> | null;
      notes?: string | null;
    };

    // For security, verify the user matches patientId or is admin/staff
    const userId = req.user!.id;
    const userType = req.user!.userType;

    const isAdminOrStaff = userType === 'ADMIN' || userType === 'STAFF';
    if (!isAdminOrStaff && data.patientId !== userId) {
      return res.status(403).json({
        success: false,
        data: null,
        error: {
          code: 'FORBIDDEN',
          message: 'Cannot create payment for another user',
          details: null,
        },
        meta: null,
      });
    }

    const payment = await this.paymentService.createPayment(data);

    res.status(201).json({
      success: true,
      data: payment,
      error: null,
      meta: null,
    });
  });

  /**
   * Update payment (process payment, update status, etc.)
   * PATCH /api/payments/:id
   */
  updatePayment = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const data = req.validatedData as {
      status?: string;
      amountPaid?: number;
      paymentMethod?: string;
      paymentMethodDetails?: Record<string, unknown> | null;
      paidAt?: string | null;
      externalTransactionId?: string | null;
      gatewayResponse?: Record<string, unknown> | null;
      notes?: string | null;
    };

    const userId = req.user!.id;
    const userType = req.user!.userType;

    const payment = await this.paymentService.updatePayment(id, userId, userType, data);

    res.json({
      success: true,
      data: payment,
      error: null,
      meta: null,
    });
  });

  /**
   * Update payment status (simplified for staff)
   * PATCH /api/payments/:id/status
   */
  updatePaymentStatus = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const { status, amountPaid, externalTransactionId, gatewayResponse } = req.body;

    const userId = req.user!.id;
    const userType = req.user!.userType;

    const payment = await this.paymentService.updatePaymentStatus(
      id,
      userId,
      userType,
      status,
      amountPaid,
      externalTransactionId,
      gatewayResponse
    );

    res.json({
      success: true,
      data: payment,
      error: null,
      meta: null,
    });
  });

  /**
   * Get billing information for an appointment
   * GET /api/payments/appointment/:appointmentId/billing
   */
  getBillingInfo = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { appointmentId } = req.params;
    const userId = req.user!.id;
    const userType = req.user!.userType;

    const billingInfo = await this.paymentService.getBillingInfo(appointmentId, userId, userType);

    res.json({
      success: true,
      data: billingInfo,
      error: null,
      meta: null,
    });
  });

  // ==================== REFUND ENDPOINTS ====================

  /**
   * List refunds with filters and pagination
   * GET /api/refunds
   */
  listRefunds = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const filters = req.validatedQuery as {
      page?: number;
      limit?: number;
      status?: string;
      reason?: string;
      paymentId?: string;
      appointmentId?: string;
      processedBy?: string;
      dateFrom?: string;
      dateTo?: string;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    };

    const userId = req.user!.id;
    const userType = req.user!.userType;

    const result = await this.paymentService.listRefunds(filters, userId, userType);

    res.json({
      success: true,
      data: result.data,
      error: null,
      meta: result.meta,
    });
  });

  /**
   * Get refund by ID
   * GET /api/refunds/:id
   */
  getRefund = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.id;
    const userType = req.user!.userType;

    const refund = await this.paymentService.getRefund(id, userId, userType);

    res.json({
      success: true,
      data: refund,
      error: null,
      meta: null,
    });
  });

  /**
   * Initiate refund
   * POST /api/refunds
   */
  createRefund = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const data = req.validatedData as {
      paymentId: string;
      appointmentId: string;
      amount: number;
      reason: string;
      reasonNotes?: string | null;
    };

    const userId = req.user!.id;
    const userType = req.user!.userType;

    const refund = await this.paymentService.createRefund(data, userId, userType);

    res.status(201).json({
      success: true,
      data: refund,
      error: null,
      meta: null,
    });
  });

  /**
   * Update refund status (process/approve/reject)
   * PATCH /api/refunds/:id
   */
  updateRefund = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const { status, externalRefundId, gatewayResponse } = req.body;

    const userId = req.user!.id;
    const userType = req.user!.userType;

    const refund = await this.paymentService.updateRefundStatus(
      id,
      userId,
      userType,
      status,
      externalRefundId,
      gatewayResponse
    );

    res.json({
      success: true,
      data: refund,
      error: null,
      meta: null,
    });
  });

  /**
   * Process refund (approve/reject) - simplified for staff
   * PATCH /api/refunds/:id/process
   */
  processRefund = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const { status, externalRefundId, gatewayResponse } = req.body;

    const userId = req.user!.id;
    const userType = req.user!.userType;

    const refund = await this.paymentService.updateRefundStatus(
      id,
      userId,
      userType,
      status,
      externalRefundId,
      gatewayResponse
    );

    res.json({
      success: true,
      data: refund,
      error: null,
      meta: null,
    });
  });
}

// Factory function for dependency injection
export function createPaymentController(paymentService: PaymentService): PaymentController {
  return new PaymentController(paymentService);
}
