'use client';

/**
 * TanStack Query hook for global search across the portals.
 *
 * Replaces the hardcoded mock results in GlobalSearch with live data from the API.
 * Each role searches the entities it is allowed to see:
 * - patient: doctors, own appointments, recent prescriptions
 * - doctor: their patients, their appointments, recent prescriptions
 * - staff: patients, doctors, appointments
 * - admin: users, doctors, appointments, clinics
 *
 * Endpoints are fetched in parallel with Promise.allSettled so a single failing
 * endpoint never blocks the rest of the search results.
 */

import { useQuery } from '@tanstack/react-query';
import {
  appointmentApi,
  clinicApi,
  doctorApi,
  patientApi,
  prescriptionApi,
  userApi,
  type AppointmentResponse,
  type DoctorAppointmentResponse,
  type PrescriptionResponse,
} from '@/lib/api';

export type SearchRole = 'patient' | 'doctor' | 'staff' | 'admin';

export interface SearchHit {
  id: string;
  title: string;
  detail: string;
  category: string;
  destination: string;
  icon: 'doctor' | 'patient' | 'appointment' | 'prescription' | 'user' | 'clinic';
}

interface SearchOptions {
  query: string;
  role: SearchRole;
  limit?: number;
}

const DEFAULT_LIMIT = 5;

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-us', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-us', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function appointmentStatusLabel(status: string): string {
  const map: Record<string, string> = {
    SCHEDULED: 'Confirmed',
    CONFIRMED: 'Confirmed',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
    NO_SHOW: 'No-show',
  };
  return map[status] || status;
}

type AppointmentItem = DoctorAppointmentResponse | AppointmentResponse;

function toAppointmentHit(
  appointment: AppointmentItem,
  role: SearchRole,
  destination: string
): SearchHit {
  const start = new Date(appointment.slot.startTime);
  const date = start.toLocaleDateString('en-us', { month: 'short', day: 'numeric' });
  const time = formatTime(appointment.slot.startTime);

  const isPatient = role === 'patient';
  const title = isPatient
    ? `Appointment with Dr. ${appointment.doctor.firstName} ${appointment.doctor.lastName}`
    : `${appointment.patient.firstName} ${appointment.patient.lastName}`;

  const detail = isPatient
    ? `${date} · ${time}`
    : `${date} · ${time} · ${appointmentStatusLabel(appointment.status)}`;

  return {
    id: appointment.id,
    title,
    detail,
    category: 'Appointments',
    destination,
    icon: 'appointment',
  };
}

function toPrescriptionHit(
  prescription: PrescriptionResponse,
  role: SearchRole,
  destination: string
): SearchHit {
  const doctorName = prescription.appointment?.doctor
    ? `Dr. ${prescription.appointment.doctor.firstName} ${prescription.appointment.doctor.lastName}`
    : null;
  const patientName = prescription.appointment?.patient
    ? `${prescription.appointment.patient.firstName} ${prescription.appointment.patient.lastName}`
    : null;
  const medCount = prescription.medications.length;

  const title = prescription.diagnosis || 'Untitled prescription';
  const detail =
    (role === 'patient' && doctorName ? `Prescribed by ${doctorName}` : null) ||
    (patientName ? `For ${patientName}` : null) ||
    `${medCount} medication${medCount !== 1 ? 's' : ''}`;

  return {
    id: prescription.id,
    title,
    detail: `${detail} · ${formatDate(prescription.createdAt)}`,
    category: 'Prescriptions',
    destination,
    icon: 'prescription',
  };
}

async function searchAll({
  query,
  role,
  limit = DEFAULT_LIMIT,
}: SearchOptions): Promise<SearchHit[]> {
  const fetchPatientList = () =>
    patientApi.getDoctorPatientList({ search: query, limit }).then((response) =>
      response.data.map((patient) => ({
        id: patient.id,
        title: `${patient.firstName} ${patient.lastName}`,
        detail: (() => {
          const visits = patient.totalAppointments;
          const lastVisit = patient.lastVisit ? formatDate(patient.lastVisit) : null;
          if (!visits) return 'No appointments yet';
          return `${visits} appointment${visits !== 1 ? 's' : ''} · last visit ${lastVisit}`;
        })(),
        category: 'Patients' as const,
        destination: 'Patients' as const,
        icon: 'patient' as const,
      }))
    );

  const fetchDoctors = () =>
    doctorApi.searchDoctors({ search: query, limit }).then((response) =>
      response.data.map((doctor) => ({
        id: doctor.id,
        title: `Dr. ${doctor.user.firstName} ${doctor.user.lastName}`,
        detail:
          [doctor.specialty, doctor.designation].filter(Boolean).join(' · ') || 'General Medicine',
        category: 'Doctors' as const,
        destination: role === 'patient' ? ('Find Doctors' as const) : ('Doctors' as const),
        icon: 'doctor' as const,
      }))
    );

  const fetchPatientAppointments = () =>
    appointmentApi
      .listAppointments({ search: query, limit })
      .then((response) =>
        response.data.map((appointment) => toAppointmentHit(appointment, role, 'Appointments'))
      );

  const fetchDoctorAppointments = () =>
    appointmentApi
      .getDoctorAppointments({ patientSearch: query, limit })
      .then((response) =>
        response.data.map((appointment) => toAppointmentHit(appointment, role, 'Appointments'))
      );

  const fetchRecentPrescriptions = (isPatient: boolean) =>
    (isPatient
      ? prescriptionApi.getRecentByPatient(limit)
      : prescriptionApi.getRecentByDoctor(limit)
    ).then((prescriptions) =>
      prescriptions.map((prescription) => toPrescriptionHit(prescription, role, 'Prescriptions'))
    );

  const fetchUsers = () =>
    userApi.listUsers({ search: query, limit }).then((response) =>
      response.data.map((user) => ({
        id: user.id,
        title: `${user.firstName} ${user.lastName}`,
        detail: `${user.userType} · ${user.email}`,
        category: 'Users' as const,
        destination: 'Users' as const,
        icon: 'user' as const,
      }))
    );

  const fetchClinics = () =>
    clinicApi.listClinics({ search: query, limit }).then((response) =>
      response.data.map((clinic) => ({
        id: clinic.id,
        title: clinic.name,
        detail: `${clinic.doctors} doctors · ${clinic.departments} departments`,
        category: 'Clinics' as const,
        destination: 'Clinics' as const,
        icon: 'clinic' as const,
      }))
    );

  const endpointPromises: Promise<SearchHit[]>[] = [];
  if (role === 'patient') {
    endpointPromises.push(
      fetchDoctors(),
      fetchPatientAppointments(),
      fetchRecentPrescriptions(true)
    );
  } else if (role === 'doctor') {
    endpointPromises.push(
      fetchPatientList(),
      fetchDoctorAppointments(),
      fetchRecentPrescriptions(false)
    );
  } else if (role === 'staff') {
    endpointPromises.push(fetchPatientList(), fetchDoctors(), fetchDoctorAppointments());
  } else {
    // admin
    endpointPromises.push(fetchUsers(), fetchDoctors(), fetchPatientAppointments(), fetchClinics());
  }

  const settled = await Promise.allSettled(endpointPromises);
  return settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
}

export function useGlobalSearch({ query, role }: { query: string; role: SearchRole }) {
  return useQuery({
    queryKey: ['global-search', role, query],
    queryFn: () => searchAll({ query, role }),
    enabled: Boolean(query.trim()) && query.trim().length >= 2,
    retry: false,
    staleTime: 0,
    gcTime: 60 * 1000,
  });
}
