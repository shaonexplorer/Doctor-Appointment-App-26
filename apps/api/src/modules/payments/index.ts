/**
 * Payments Module
 * Self-contained payments module with controllers, services, routes, validators, and types
 */

export * from './types';
export * from './validators';
export { PaymentService, createPaymentService } from './services/paymentService';
export { PaymentController, createPaymentController } from './controllers/paymentController';
export { createPaymentRoutes } from './routes/paymentRoutes';

// Module factory for dependency injection
import type {
  PaymentRepository,
  RefundRepository,
  AppointmentRepository,
} from '../../repositories';
import type { PrismaClient } from '@prisma/client';
import { PaymentService } from './services/paymentService';
import { PaymentController } from './controllers/paymentController';
import { createPaymentRoutes } from './routes/paymentRoutes';

export interface PaymentsModule {
  service: PaymentService;
  controller: PaymentController;
  routes: ReturnType<typeof createPaymentRoutes>;
}

export function createPaymentsModule(
  paymentRepository: PaymentRepository,
  refundRepository: RefundRepository,
  appointmentRepository: AppointmentRepository,
  prisma: PrismaClient
): PaymentsModule {
  const service = new PaymentService(
    paymentRepository,
    refundRepository,
    appointmentRepository,
    prisma
  );
  const controller = new PaymentController(service);
  const routes = createPaymentRoutes(controller);

  return {
    service,
    controller,
    routes,
  };
}
