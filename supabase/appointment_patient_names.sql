-- Run once on projects created before patient names were stored with bookings.
alter table public.appointment_owners
  add column if not exists patient_name text not null default ''
  check (char_length(patient_name) <= 120);
