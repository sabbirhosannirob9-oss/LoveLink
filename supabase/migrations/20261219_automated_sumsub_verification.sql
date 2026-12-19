-- Automated Sumsub identity + liveness verification.
-- Run after schema.sql and the existing launch_patch.sql.
begin;

alter table public.profiles
  add column if not exists gender text,
  add column if not exists gender_locked boolean not null default false,
  add column if not exists sumsub_applicant_id text;

alter table public.profiles
  drop constraint if exists profiles_gender_check;
alter table public.profiles
  add constraint profiles_gender_check
  check (gender is null or gender in ('female','male','non_binary','prefer_not_to_say'));

create unique index if not exists profiles_sumsub_applicant_id_uidx
  on public.profiles(sumsub_applicant_id)
  where sumsub_applicant_id is not null;

create or replace function public.guard_profile_gender_lock()
returns trigger language plpgsql security definer set search_path=public
as $fn$
begin
  if auth.uid() = old.id and not public.is_staff() then
    if old.gender_locked and new.gender is distinct from old.gender then
      raise exception 'Gender is locked after successful identity verification';
    end if;
    if new.gender_locked is distinct from old.gender_locked
       or new.sumsub_applicant_id is distinct from old.sumsub_applicant_id then
      raise exception 'Verification-controlled fields cannot be edited by users';
    end if;
  end if;
  return new;
end
$fn$;

drop trigger if exists lovelink_guard_profile_gender_lock on public.profiles;
create trigger lovelink_guard_profile_gender_lock
before update on public.profiles
for each row execute function public.guard_profile_gender_lock();

alter table public.face_verifications
  add column if not exists provider text,
  add column if not exists provider_applicant_id text,
  add column if not exists provider_review_answer text,
  add column if not exists failure_reason text;

create index if not exists face_verifications_user_created_idx
  on public.face_verifications(user_id, created_at desc);

-- A user may set their own gender only before it is locked. They cannot mark themselves verified.
commit;