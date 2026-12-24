-- Add CHECKED_IN appointment status and check-in timestamp
-- Supports the staff/doctor patient check-in workflow (spec §4.1)

-- 1. Add CHECKED_IN to the AppointmentStatus enum
-- PostgreSQL requires adding a new enum value via ALTER TYPE
ALTER TYPE "AppointmentStatus" ADD VALUE 'CHECKED_IN';

-- 2. Add checkedAt timestamp column to the appointment table
ALTER TABLE "Appointment" ADD COLUMN "checked_at" TIMESTAMP(3);
