-- LoveLink launch patch: run once AFTER supabase/schema.sql in Supabase SQL Editor.
-- Includes adult confirmation, protected verification review, live matching/chat cleanup, private media/realtime and server mission progress.
begin;
-- LoveLink live matchmaking migration
-- Run once in Supabase SQL Editor after the existing schema.sql.
begin;

alter table public.profiles add column if not exists adult_confirmed boolean not null default false;

create or replace function public.join_matching_queue()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pref public.user_preferences%rowtype;
  v_profile public.profiles%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if exists (
    select 1 from public.user_bans b
    where b.user_id = auth.uid()
      and b.starts_at <= now()
      and (b.permanent or b.ends_at is null or b.ends_at > now())
  ) then raise exception 'Account is restricted from matching'; end if;

  select * into v_profile from public.profiles where id = auth.uid();
  if not found then raise exception 'Complete your profile before matching'; end if;
  if not v_profile.adult_confirmed then raise exception 'Confirm that you are 18 or older in profile setup'; end if;
  if v_profile.verification_status <> 'verified' then raise exception 'Face verification approval is required before matching'; end if;
  select * into v_pref from public.user_preferences where user_id = auth.uid();

  insert into public.match_queue(
    user_id, talk_preference, country_filter, age_filter,
    language_code, interests, safe_mode, queue_status, queued_at, matched_chat_id
  ) values (
    auth.uid(),
    coalesce(v_pref.talk_preference, 'anyone'),
    v_pref.country_filter,
    coalesce(v_pref.age_filter, 'any'),
    coalesce(v_profile.language_code, 'en'),
    coalesce(v_pref.interests, '{}'),
    coalesce(v_pref.safe_mode, true),
    'waiting', now(), null
  )
  on conflict (user_id) do update set
    talk_preference = excluded.talk_preference,
    country_filter = excluded.country_filter,
    age_filter = excluded.age_filter,
    language_code = excluded.language_code,
    interests = excluded.interests,
    safe_mode = excluded.safe_mode,
    queue_status = 'waiting',
    queued_at = now(),
    matched_chat_id = null;
end;
$$;

create or replace function public.try_matchmaking()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me public.match_queue%rowtype;
  v_my_country char(2);
  v_my_age_filter text;
  v_my_verified boolean;
  v_candidate_id uuid;
  v_chat_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  select * into v_me
  from public.match_queue
  where user_id = auth.uid() and queue_status = 'waiting'
  for update;
  if not found then
    select matched_chat_id into v_chat_id
    from public.match_queue where user_id = auth.uid();
    return v_chat_id;
  end if;

  select country_code,
         verification_status='verified',
         case age_range
           when '18–24' then '18-22'
           when '25–34' then '23-27'
           when '35–44' then '28-35'
           when '45–54' then '36+'
           when '55+' then '36+'
           else 'any'
         end
    into v_my_country,v_my_verified,v_my_age_filter
  from public.profiles where id = auth.uid();

  select q.user_id into v_candidate_id
  from public.match_queue q
  join public.profiles candidate on candidate.id = q.user_id
  where q.queue_status = 'waiting'
    and q.user_id <> auth.uid()
    and (q.country_filter is null or q.country_filter = v_my_country)
    and (v_me.country_filter is null or candidate.country_code = v_me.country_filter)
    and (v_me.age_filter = 'any' or case candidate.age_range
      when '18–24' then '18-22' when '25–34' then '23-27'
      when '35–44' then '28-35' when '45–54' then '36+'
      when '55+' then '36+' else 'any' end = v_me.age_filter)
    and (q.age_filter = 'any' or v_my_age_filter = q.age_filter)
    and (not v_me.safe_mode or candidate.verification_status = 'verified')
    and (not q.safe_mode or coalesce(v_my_verified,false))
    and (q.language_code = v_me.language_code or q.language_code = 'any' or v_me.language_code = 'any')
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = q.user_id)
         or (b.blocker_id = q.user_id and b.blocked_id = auth.uid())
    )
    and not exists (
      select 1 from public.user_bans b
      where b.user_id = q.user_id and b.starts_at <= now()
        and (b.permanent or b.ends_at is null or b.ends_at > now())
    )
  order by q.queued_at
  limit 1
  for update of q skip locked;

  if v_candidate_id is null then return null; end if;

  insert into public.chats(kind, status, created_by, expires_at)
  values ('stranger', 'active', auth.uid(), now() + interval '1 hour')
  returning id into v_chat_id;

  insert into public.chat_members(chat_id, user_id)
  values (v_chat_id, auth.uid()), (v_chat_id, v_candidate_id);

  update public.match_queue
  set queue_status = 'matched', matched_chat_id = v_chat_id
  where user_id in (auth.uid(), v_candidate_id);

  return v_chat_id;
end;
$$;

revoke all on function public.join_matching_queue() from public;
revoke all on function public.try_matchmaking() from public;
grant execute on function public.join_matching_queue() to authenticated;
grant execute on function public.try_matchmaking() to authenticated;


-- Prevent users from editing trusted account fields through the profile update policy.
create or replace function public.guard_profile_privileged_fields()
returns trigger language plpgsql security definer set search_path=public
as $fn$
begin
  if auth.uid()=old.id and not public.is_staff() then
    if new.role is distinct from old.role
      or (new.verification_status is distinct from old.verification_status and not (old.verification_status in ('unverified','rejected','review') and new.verification_status='pending'))
      or new.verified_at is distinct from old.verified_at
      or new.coins is distinct from old.coins
      or new.trust_score is distinct from old.trust_score
      or new.total_chats is distinct from old.total_chats
      or new.total_friends is distinct from old.total_friends
      or new.total_gifts_sent is distinct from old.total_gifts_sent then
      raise exception 'Trusted profile fields can only be changed by the moderation service';
    end if;
  end if;
  return new;
end $fn$;
drop trigger if exists lovelink_guard_profile_privileged_fields on public.profiles;
create trigger lovelink_guard_profile_privileged_fields before update on public.profiles
for each row execute function public.guard_profile_privileged_fields();

create or replace function public.review_face_verification(
  p_verification_id uuid,p_status public.verification_status,p_note text default null
)
returns void language plpgsql security definer set search_path=public
as $fn$
declare v_user_id uuid;
begin
  if not public.is_staff() then raise exception 'Moderator access required'; end if;
  if p_status not in ('verified','rejected','review') then raise exception 'Invalid review status'; end if;
  update public.face_verifications
  set status=p_status,reviewed_by=auth.uid(),review_note=left(coalesce(p_note,''),1000),reviewed_at=now()
  where id=p_verification_id and status='pending'
  returning user_id into v_user_id;
  if v_user_id is null then raise exception 'Pending verification request not found'; end if;
  update public.profiles
  set verification_status=p_status,verified_at=case when p_status='verified' then now() else null end
  where id=v_user_id;
  if p_status='verified' then
    update public.profiles set coins=coins+100 where id=v_user_id;
    insert into public.coin_transactions(user_id,amount,reason,reference_id)
    values(v_user_id,100,'verification',p_verification_id);
  end if;
end $fn$;
revoke all on function public.review_face_verification(uuid,public.verification_status,text) from public;
grant execute on function public.review_face_verification(uuid,public.verification_status,text) to authenticated;


create or replace function public.is_chat_member(p_chat_id uuid)
returns boolean language sql stable security definer set search_path=public
as $fn$
  select exists(
    select 1 from public.chat_members cm
    join public.chats ch on ch.id=cm.chat_id
    where cm.chat_id=p_chat_id and cm.user_id=auth.uid()
      and cm.left_at is null and ch.status='active'
  );
$fn$;

create or replace function public.leave_chat(p_chat_id uuid)
returns void language plpgsql security definer set search_path=public
as $fn$
declare v_kind public.chat_kind;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.is_chat_member(p_chat_id) then raise exception 'Not a chat member'; end if;
  select kind into v_kind from public.chats where id=p_chat_id for update;
  if v_kind='stranger' then
    delete from public.messages where chat_id=p_chat_id;
    delete from public.message_reactions where message_id in (select id from public.messages where chat_id=p_chat_id);
    update public.chats set status='ended',ended_at=now() where id=p_chat_id;
    delete from public.chat_members where chat_id=p_chat_id;
    update public.match_queue set queue_status='cancelled',matched_chat_id=null where matched_chat_id=p_chat_id;
  else
    update public.chat_members set left_at=now() where chat_id=p_chat_id and user_id=auth.uid();
  end if;
end $fn$;
revoke all on function public.leave_chat(uuid) from public;
grant execute on function public.leave_chat(uuid) to authenticated;

-- LoveLink realtime chat and private attachment storage
begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('chat-attachments','chat-attachments',false,8388608,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict(id) do update set public=false,file_size_limit=8388608,
  allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "chat attachment member read" on storage.objects;
create policy "chat attachment member read" on storage.objects for select to authenticated
using(bucket_id='chat-attachments' and exists(
  select 1 from public.chat_members cm
  where cm.chat_id=(storage.foldername(name))[1]::uuid
    and cm.user_id=auth.uid() and cm.left_at is null
));

drop policy if exists "chat attachment owner upload" on storage.objects;
create policy "chat attachment owner upload" on storage.objects for insert to authenticated
with check(bucket_id='chat-attachments'
  and (storage.foldername(name))[2]=auth.uid()::text
  and exists(select 1 from public.chat_members cm
    where cm.chat_id=(storage.foldername(name))[1]::uuid
      and cm.user_id=auth.uid() and cm.left_at is null)
);

drop policy if exists "chat attachment owner delete" on storage.objects;
create policy "chat attachment owner delete" on storage.objects for delete to authenticated
using(bucket_id='chat-attachments'
  and (storage.foldername(name))[2]=auth.uid()::text
  and exists(select 1 from public.chat_members cm
    where cm.chat_id=(storage.foldername(name))[1]::uuid
      and cm.user_id=auth.uid() and cm.left_at is null)
);

do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='call_sessions') then
    alter publication supabase_realtime add table public.call_sessions;
  end if;
end $$;

-- LoveLink mission progress is derived from verified server-side events.
begin;

create or replace function public.bump_user_mission(p_user_id uuid,p_code text)
returns void language plpgsql security definer set search_path=public
as $$
declare v_id uuid; v_target integer;
begin
  select id,target_count into v_id,v_target from public.missions
  where code=p_code and active=true and (valid_date is null or valid_date>=current_date);
  if v_id is null then return; end if;
  insert into public.user_missions(user_id,mission_id,progress,completed_at)
  values(p_user_id,v_id,1,case when v_target<=1 then now() else null end)
  on conflict(user_id,mission_id) do update set
    progress=least(public.user_missions.progress+1,v_target),
    completed_at=case when public.user_missions.progress+1>=v_target
      then coalesce(public.user_missions.completed_at,now())
      else public.user_missions.completed_at end;
end $$;

create or replace function public.on_chat_completed_missions()
returns trigger language plpgsql security definer set search_path=public
as $$
declare m record;
begin
  if new.status='ended' and old.status is distinct from new.status then
    for m in select user_id from public.chat_members where chat_id=new.id and left_at is null loop
      perform public.bump_user_mission(m.user_id,'complete_chat_1');
      perform public.bump_user_mission(m.user_id,'complete_chats_3');
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists lovelink_chat_mission_progress on public.chats;
create trigger lovelink_chat_mission_progress after update of status on public.chats
for each row execute function public.on_chat_completed_missions();

create or replace function public.on_friendship_mission_progress()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  perform public.bump_user_mission(new.user_low,'make_friend_1');
  perform public.bump_user_mission(new.user_high,'make_friend_1');
  return new;
end $$;
drop trigger if exists lovelink_friend_mission_progress on public.friendships;
create trigger lovelink_friend_mission_progress after insert on public.friendships
for each row execute function public.on_friendship_mission_progress();

create or replace function public.on_gift_mission_progress()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  perform public.bump_user_mission(new.sender_id,'send_gift_1');
  return new;
end $$;
drop trigger if exists lovelink_gift_mission_progress on public.gift_events;
create trigger lovelink_gift_mission_progress after insert on public.gift_events
for each row execute function public.on_gift_mission_progress();

create or replace function public.record_daily_visit()
returns void language plpgsql security definer set search_path=public
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform public.bump_user_mission(auth.uid(),'daily_visit');
end $$;
revoke all on function public.record_daily_visit() from public;
grant execute on function public.record_daily_visit() to authenticated;


-- Automated Sumsub identity verification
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

commit;
