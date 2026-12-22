-- Consent (India's DPDP Act): when each person agreed to the terms and privacy policy, and to processing their
-- health data, and which version of the wording they saw. Set by the person themselves on the consent screen.
alter table public.profiles add column if not exists consent_at timestamptz;
alter table public.profiles add column if not exists consent_version text check (char_length(consent_version) <= 20);
