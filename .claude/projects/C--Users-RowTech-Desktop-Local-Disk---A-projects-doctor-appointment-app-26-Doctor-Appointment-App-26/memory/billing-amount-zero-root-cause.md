---
name: billing-amount-zero-root-cause
description: Root cause and fix for bill amount showing 0 in payments/billing tables
metadata:
  type: reference
---

## Root cause

**No `Transaction`/`Payment` table exists** in `apps/api/prisma/schema.prisma`. Billing is intentionally derived from `Appointment.paymentStatus` + `DoctorProfile.fee` (see `apps/web/src/hooks/usePayments.ts`: "Reads are powered by the appointments API (each appointment carries paymentStatus and the doctor's fee)"). So there is no missing transaction table to create — the data model derives bills from appointments.

**The real bug:** the payments tables (`AdminPayments` at `apps/web/src/components/admin-payments/admin-payments.tsx`, and the real `StaffBilling`/`StaffBillingNew`) use `usePayments()` → `appointmentApi.listAppointments()` → `GET /api/appointments` → `AppointmentRepository.findMany()` (`apps/api/src/repositories/appointmentRepository.ts:153`).

That repository method's Prisma `include` for the `doctor` relation selects only `{ id, email, firstName, lastName, phone, userType }` — it does **not** include `doctorProfile`, so the doctor's `fee` is never fetched. The frontend transform reads `appointment.doctorProfile?.fee ?? 0` (`usePayments.ts:177`), which is `undefined ?? 0` = **`0` for every transaction**.

## Fix pattern already established

Three other repository methods already do this correctly and should be mirrored in `findMany`:
- `getUpcomingWithDetails` (appointmentRepository.ts:399)
- `getCompletedWithPrescriptions` (appointmentRepository.ts:461)
- `findManyForTimeline` (appointmentRepository.ts:521)

Each includes `doctor: { include: { doctorProfile: { select: { specialty, designation, fee } } } }` and exposes `doctorProfile` at the top level via `doctorProfile: appt.doctor?.doctorProfile || null`, matching the frontend `AppointmentResponse` type (`apps/web/src/lib/api.ts:708`) which expects top-level `doctorProfile`.

## Files to change

1. `apps/api/src/repositories/appointmentRepository.ts` — `findMany`:
   - Add `doctorProfile: { select: { specialty: true, designation: true, fee: true } }` to the `doctor` include.
   - Map results to add top-level `doctorProfile: appt.doctor?.doctorProfile || null` (consistent with the pattern above).
   - Update `AppointmentWithRelations` type to include `doctorProfile` for type safety.

2. (Defensive, optional) `apps/web/src/hooks/usePayments.ts:177` — `transformAppointmentToPaymentFormat` reads `appointment.doctorProfile?.fee`; once backend returns top-level `doctorProfile`, this works. No change strictly needed.

## Verification

- `npm run typecheck` (workspace api + web) should pass.
- After seeding/DB with doctor profiles having fees, `GET /api/appointments` should return `doctorProfile.fee` and the payments Amount column should no longer be 0.

Related: [[use-payments-hook]], [[appointment-repository-find-many]]
