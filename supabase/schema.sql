-- LoveLink — single-run Supabase foundation
-- Run once in Supabase SQL Editor. Requires the standard Supabase auth/storage schemas.
begin;

create extension if not exists pgcrypto;
create extension if not exists citext;

do $$ begin
  create type public.app_role as enum ('user','moderator','admin');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.verification_status as enum ('unverified','pending','verified','rejected','review');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.chat_kind as enum ('stranger','friend');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.chat_status as enum ('active','ended','expired','blocked');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.report_status as enum ('reviewing','warning_given','actioned','dismissed');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname citext unique,
  bio varchar(100) not null default '',
  role public.app_role not null default 'user',
  verification_status public.verification_status not null default 'unverified',
  verified_at timestamptz,
  country_code char(2),
  language_code varchar(12) not null default 'en',
  age_range varchar(12),
  private_profile boolean not null default false,
  avatar_key text,
  trust_score smallint not null default 75 check (trust_score between 0 and 100),
  coins bigint not null default 0 check (coins >= 0),
  total_chats integer not null default 0 check (total_chats >= 0),
  total_friends integer not null default 0 check (total_friends >= 0),
  total_gifts_sent integer not null default 0 check (total_gifts_sent >= 0),
  last_nickname_change_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint nickname_length check (nickname is null or char_length(nickname::text) between 3 and 20)
);

create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  talk_preference text not null default 'anyone' check (talk_preference in ('anyone','male','female')),
  safe_mode boolean not null default true,
  country_filter char(2),
  age_filter text not null default 'any' check (age_filter in ('any','18-22','23-27','28-35','36+')),
  interests text[] not null default '{}',
  theme text not null default 'dark' check (theme in ('light','dark','system')),
  chat_theme text not null default 'purple',
  ghost_mode boolean not null default false,
  notifications_enabled boolean not null default true,
  auto_reply_enabled boolean not null default false,
  auto_reply_text varchar(200) not null default 'I am a bit busy, will talk in 5 minutes',
  quick_replies text[] not null default array['Hi','How are you?','Do you listen to music?','Where are you from?','Next?'],
  updated_at timestamptz not null default now()
);

create table if not exists public.face_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status public.verification_status not null default 'pending',
  liveness_passed boolean not null default false,
  confidence numeric(5,2) check (confidence between 0 and 100),
  attempt_number integer not null default 1 check (attempt_number > 0),
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
-- No face images, video, inferred gender, or biometric templates are stored.

create table if not exists public.nickname_changes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  old_nickname citext,
  new_nickname citext not null,
  changed_at timestamptz not null default now()
);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  chat_id uuid,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (sender_id <> receiver_id),
  unique(sender_id, receiver_id, chat_id)
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_low uuid not null references public.profiles(id) on delete cascade,
  user_high uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (user_low < user_high),
  unique(user_low,user_high)
);

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  kind public.chat_kind not null default 'stranger',
  status public.chat_status not null default 'active',
  created_by uuid references public.profiles(id) on delete set null,
  expires_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  constraint stranger_expiry check (kind <> 'stranger' or expires_at is not null)
);

create table if not exists public.chat_members (
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key(chat_id,user_id)
);

alter table public.friend_requests drop constraint if exists friend_requests_chat_id_fkey;
alter table public.friend_requests add constraint friend_requests_chat_id_fkey
  foreign key(chat_id) references public.chats(id) on delete set null;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text,
  message_type text not null default 'text' check (message_type in ('text','sticker','system','gift','voice_signal','image_signal')),
  sticker_key text,
  reply_to uuid references public.messages(id) on delete set null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (body is not null or sticker_key is not null or message_type <> 'text')
);

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null check (reaction in ('heart','laugh','surprised','sad','angry')),
  created_at timestamptz not null default now(),
  primary key(message_id,user_id)
);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(blocker_id,blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  chat_id uuid references public.chats(id) on delete set null,
  reason text not null check (reason in ('sexual_message','bad_image','spam','fake_profile','harassment','other')),
  details varchar(1000),
  status public.report_status not null default 'reviewing',
  moderator_id uuid references public.profiles(id) on delete set null,
  moderator_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check (reporter_id <> reported_id)
);

create table if not exists public.user_bans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  permanent boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.coin_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null check (amount <> 0),
  reason text not null check (reason in ('daily_login','chat_complete','friend_accept','verification','gift_received','mission','badge','admin_adjustment')),
  reference_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.gifts (
  id text primary key,
  name text not null,
  coin_price integer not null check (coin_price > 0),
  svg_key text not null,
  active boolean not null default true
);

insert into public.gifts(id,name,coin_price,svg_key) values
 ('flower','Flower',10,'flower'),('heart','Heart',20,'heart'),('star','Star',50,'star'),
 ('ring','Ring',100,'ring'),('crown','Crown',500,'crown')
on conflict(id) do update set name=excluded.name,coin_price=excluded.coin_price,svg_key=excluded.svg_key;

create table if not exists public.gift_events (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  gift_id text not null references public.gifts(id),
  coin_price integer not null check (coin_price > 0),
  created_at timestamptz not null default now(),
  check(sender_id <> receiver_id)
);

create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  title text not null,
  description text not null,
  reward_coins integer not null check(reward_coins > 0),
  target_count integer not null default 1 check(target_count > 0),
  active boolean not null default true,
  valid_date date,
  created_at timestamptz not null default now()
);

create table if not exists public.user_missions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  progress integer not null default 0 check(progress >= 0),
  completed_at timestamptz,
  claimed_at timestamptz,
  primary key(user_id,mission_id)
);

create table if not exists public.badges (
  id text primary key,
  name text not null,
  description text not null,
  reward_coins integer not null default 0 check(reward_coins >= 0),
  svg_key text not null
);
insert into public.badges(id,name,description,reward_coins,svg_key) values
 ('verified','Verified','Completed the platform verification process.',0,'verified'),
 ('top_chatter','Top Chatter','Completed 100 conversations.',25,'top-chatter'),
 ('good_friend','Good Friend','Made 20 friends.',25,'good-friend'),
 ('gift_king','Gift King','Sent 50 gifts.',50,'gift-king'),
 ('streak_king','Streak King','Reached a 7-day streak.',50,'streak-king'),
 ('safe_guard','Safe Guard','Maintained 30 days without a report or ban.',50,'safe-guard')
on conflict(id) do nothing;

create table if not exists public.user_badges (
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_id text not null references public.badges(id) on delete cascade,
  earned_at timestamptz not null default now(),
  primary key(user_id,badge_id)
);

create table if not exists public.daily_streaks (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  current_streak integer not null default 0 check(current_streak >= 0),
  longest_streak integer not null default 0 check(longest_streak >= 0),
  last_active_date date
);

create table if not exists public.chat_ratings (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  rater_id uuid not null references public.profiles(id) on delete cascade,
  rated_id uuid not null references public.profiles(id) on delete cascade,
  score smallint not null check(score between 1 and 5),
  created_at timestamptz not null default now(),
  unique(chat_id,rater_id),
  check(rater_id <> rated_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check(kind in ('friend_request','friend_accepted','friend_message','gift','coin','mission','badge','system')),
  title text not null,
  body text not null,
  payload jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.moderation_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check(event_type in ('bad_word_warning','last_warning','auto_report','ban','unban','trust_adjustment')),
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.user_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  is_online boolean not null default false,
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_nickname on public.profiles(nickname);
create index if not exists idx_chats_status_expiry on public.chats(status,expires_at);
create index if not exists idx_chat_members_user on public.chat_members(user_id,chat_id);
create index if not exists idx_messages_chat_created on public.messages(chat_id,created_at desc);
create index if not exists idx_reports_status_created on public.reports(status,created_at desc);
create index if not exists idx_notifications_user_created on public.notifications(user_id,created_at desc);
create index if not exists idx_coin_transactions_user on public.coin_transactions(user_id,created_at desc);
create index if not exists idx_friend_requests_receiver on public.friend_requests(receiver_id,status,created_at desc);

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('moderator','admin')); $$;

create or replace function public.is_chat_member(p_chat_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.chat_members cm where cm.chat_id=p_chat_id and cm.user_id=auth.uid()); $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  insert into public.profiles(id,nickname)
  values(new.id, nullif(left(coalesce(new.raw_user_meta_data->>'nickname',''),20),''))
  on conflict(id) do nothing;
  insert into public.user_preferences(user_id) values(new.id) on conflict(user_id) do nothing;
  insert into public.daily_streaks(user_id) values(new.id) on conflict(user_id) do nothing;
  insert into public.user_presence(user_id) values(new.id) on conflict(user_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created_lovelink on auth.users;
create trigger on_auth_user_created_lovelink after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists preferences_touch_updated_at on public.user_preferences;
create trigger preferences_touch_updated_at before update on public.user_preferences for each row execute function public.touch_updated_at();

create or replace function public.set_nickname(p_nickname text)
returns void language plpgsql security definer set search_path=public
as $$
declare v_old citext; v_last timestamptz;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(trim(p_nickname)) not between 3 and 20 then raise exception 'Nickname must be 3 to 20 characters'; end if;
  select nickname,last_nickname_change_at into v_old,v_last from public.profiles where id=auth.uid() for update;
  if v_last is not null and v_last > now()-interval '7 days' then raise exception 'Nickname can only be changed once every 7 days'; end if;
  update public.profiles set nickname=trim(p_nickname),last_nickname_change_at=now() where id=auth.uid();
  insert into public.nickname_changes(user_id,old_nickname,new_nickname) values(auth.uid(),v_old,trim(p_nickname));
end $$;

create or replace function public.accept_friend_request(p_request_id uuid)
returns uuid language plpgsql security definer set search_path=public
as $$
declare r public.friend_requests; v_friendship uuid;
begin
  select * into r from public.friend_requests where id=p_request_id and receiver_id=auth.uid() and status='pending' for update;
  if not found then raise exception 'Friend request not found'; end if;
  update public.friend_requests set status='accepted',responded_at=now() where id=p_request_id;
  insert into public.friendships(user_low,user_high)
  values(least(r.sender_id,r.receiver_id),greatest(r.sender_id,r.receiver_id))
  on conflict(user_low,user_high) do update set created_at=public.friendships.created_at
  returning id into v_friendship;
  update public.chats set kind='friend',expires_at=null where id=r.chat_id;
  insert into public.coin_transactions(user_id,amount,reason,reference_id)
  values(r.sender_id,20,'friend_accept',p_request_id),(r.receiver_id,20,'friend_accept',p_request_id);
  update public.profiles set coins=coins+20,total_friends=total_friends+1 where id in (r.sender_id,r.receiver_id);
  return v_friendship;
end $$;

create or replace function public.send_gift(p_chat_id uuid,p_receiver_id uuid,p_gift_id text)
returns uuid language plpgsql security definer set search_path=public
as $$
declare v_price integer; v_id uuid;
begin
  if not public.is_chat_member(p_chat_id) then raise exception 'Not a chat member'; end if;
  if exists(select 1 from public.blocks where (blocker_id=auth.uid() and blocked_id=p_receiver_id) or (blocker_id=p_receiver_id and blocked_id=auth.uid())) then raise exception 'Gift unavailable'; end if;
  select coin_price into v_price from public.gifts where id=p_gift_id and active=true;
  if v_price is null then raise exception 'Gift unavailable'; end if;
  update public.profiles set coins=coins-v_price,total_gifts_sent=total_gifts_sent+1 where id=auth.uid() and coins>=v_price;
  if not found then raise exception 'Not enough coins'; end if;
  insert into public.gift_events(chat_id,sender_id,receiver_id,gift_id,coin_price)
  values(p_chat_id,auth.uid(),p_receiver_id,p_gift_id,v_price) returning id into v_id;
  insert into public.coin_transactions(user_id,amount,reason,reference_id) values(auth.uid(),-v_price,'admin_adjustment',v_id);
  update public.profiles set coins=coins+floor(v_price*0.5) where id=p_receiver_id;
  insert into public.coin_transactions(user_id,amount,reason,reference_id) values(p_receiver_id,floor(v_price*0.5),'gift_received',v_id);
  return v_id;
end $$;

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.face_verifications enable row level security;
alter table public.nickname_changes enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.chats enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.user_bans enable row level security;
alter table public.coin_transactions enable row level security;
alter table public.gifts enable row level security;
alter table public.gift_events enable row level security;
alter table public.missions enable row level security;
alter table public.user_missions enable row level security;
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;
alter table public.daily_streaks enable row level security;
alter table public.chat_ratings enable row level security;
alter table public.notifications enable row level security;
alter table public.moderation_events enable row level security;
alter table public.user_presence enable row level security;

drop policy if exists "profiles visible to signed in users" on public.profiles;
create policy "profiles visible to signed in users" on public.profiles for select to authenticated
using (id=auth.uid() or (private_profile=false and not exists(select 1 from public.blocks b where (b.blocker_id=auth.uid() and b.blocked_id=id) or (b.blocker_id=id and b.blocked_id=auth.uid()))) or public.is_staff());
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid() and role='user' and verification_status in ('unverified','pending','verified','rejected','review'));
drop policy if exists "own preferences" on public.user_preferences;
create policy "own preferences" on public.user_preferences for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists "verification own read" on public.face_verifications;
create policy "verification own read" on public.face_verifications for select to authenticated using(user_id=auth.uid() or public.is_staff());
drop policy if exists "verification own create" on public.face_verifications;
create policy "verification own create" on public.face_verifications for insert to authenticated with check(user_id=auth.uid() and status='pending');
drop policy if exists "nickname history own" on public.nickname_changes;
create policy "nickname history own" on public.nickname_changes for select to authenticated using(user_id=auth.uid() or public.is_staff());

drop policy if exists "friend requests participant read" on public.friend_requests;
create policy "friend requests participant read" on public.friend_requests for select to authenticated using(sender_id=auth.uid() or receiver_id=auth.uid() or public.is_staff());
drop policy if exists "friend requests sender create" on public.friend_requests;
create policy "friend requests sender create" on public.friend_requests for insert to authenticated with check(sender_id=auth.uid() and receiver_id<>auth.uid());
drop policy if exists "friend requests receiver update" on public.friend_requests;
create policy "friend requests receiver update" on public.friend_requests for update to authenticated using(receiver_id=auth.uid()) with check(receiver_id=auth.uid());
drop policy if exists "friendships participant read" on public.friendships;
create policy "friendships participant read" on public.friendships for select to authenticated using(user_low=auth.uid() or user_high=auth.uid() or public.is_staff());

drop policy if exists "chat members read own" on public.chat_members;
create policy "chat members read own" on public.chat_members for select to authenticated using(user_id=auth.uid() or public.is_staff());
drop policy if exists "chat member add self" on public.chat_members;
create policy "chat member add self" on public.chat_members for insert to authenticated with check(user_id=auth.uid());
drop policy if exists "chats member read" on public.chats;
create policy "chats member read" on public.chats for select to authenticated using(public.is_chat_member(id) or public.is_staff());
drop policy if exists "chat creator create" on public.chats;
create policy "chat creator create" on public.chats for insert to authenticated with check(created_by=auth.uid());
drop policy if exists "chat member update" on public.chats;
create policy "chat member update" on public.chats for update to authenticated using(public.is_chat_member(id)) with check(public.is_chat_member(id));

drop policy if exists "messages member read" on public.messages;
create policy "messages member read" on public.messages for select to authenticated using(public.is_chat_member(chat_id) or public.is_staff());
drop policy if exists "messages sender insert" on public.messages;
create policy "messages sender insert" on public.messages for insert to authenticated with check(sender_id=auth.uid() and public.is_chat_member(chat_id));
drop policy if exists "message sender delete" on public.messages;
create policy "message sender delete" on public.messages for delete to authenticated using(sender_id=auth.uid() or public.is_staff());
drop policy if exists "reactions chat member" on public.message_reactions;
create policy "reactions chat member" on public.message_reactions for all to authenticated using(user_id=auth.uid() and exists(select 1 from public.messages m where m.id=message_id and public.is_chat_member(m.chat_id))) with check(user_id=auth.uid() and exists(select 1 from public.messages m where m.id=message_id and public.is_chat_member(m.chat_id)));

drop policy if exists "blocks owner manage" on public.blocks;
create policy "blocks owner manage" on public.blocks for all to authenticated using(blocker_id=auth.uid()) with check(blocker_id=auth.uid() and blocked_id<>auth.uid());
drop policy if exists "reports reporter read" on public.reports;
create policy "reports reporter read" on public.reports for select to authenticated using(reporter_id=auth.uid() or public.is_staff());
drop policy if exists "reports reporter insert" on public.reports;
create policy "reports reporter insert" on public.reports for insert to authenticated with check(reporter_id=auth.uid() and reported_id<>auth.uid());
drop policy if exists "reports staff update" on public.reports;
create policy "reports staff update" on public.reports for update to authenticated using(public.is_staff()) with check(public.is_staff());
drop policy if exists "bans own read" on public.user_bans;
create policy "bans own read" on public.user_bans for select to authenticated using(user_id=auth.uid() or public.is_staff());

drop policy if exists "coin tx own read" on public.coin_transactions;
create policy "coin tx own read" on public.coin_transactions for select to authenticated using(user_id=auth.uid() or public.is_staff());
drop policy if exists "gifts public read" on public.gifts;
create policy "gifts public read" on public.gifts for select to authenticated using(active=true);
drop policy if exists "gift events participants read" on public.gift_events;
create policy "gift events participants read" on public.gift_events for select to authenticated using(sender_id=auth.uid() or receiver_id=auth.uid() or public.is_staff());

drop policy if exists "missions public read" on public.missions;
create policy "missions public read" on public.missions for select to authenticated using(active=true);
drop policy if exists "user missions own" on public.user_missions;
create policy "user missions own" on public.user_missions for select to authenticated using(user_id=auth.uid());
drop policy if exists "badges public read" on public.badges;
create policy "badges public read" on public.badges for select to authenticated using(true);
drop policy if exists "user badges public read" on public.user_badges;
create policy "user badges public read" on public.user_badges for select to authenticated using(true);
drop policy if exists "streak own read" on public.daily_streaks;
create policy "streak own read" on public.daily_streaks for select to authenticated using(user_id=auth.uid());
drop policy if exists "ratings own read" on public.chat_ratings;
create policy "ratings own read" on public.chat_ratings for select to authenticated using(rater_id=auth.uid() or rated_id=auth.uid() or public.is_staff());
drop policy if exists "ratings own insert" on public.chat_ratings;
create policy "ratings own insert" on public.chat_ratings for insert to authenticated with check(rater_id=auth.uid() and rated_id<>auth.uid() and public.is_chat_member(chat_id));
drop policy if exists "notifications own" on public.notifications;
create policy "notifications own" on public.notifications for select to authenticated using(user_id=auth.uid());
drop policy if exists "notifications mark own" on public.notifications;
create policy "notifications mark own" on public.notifications for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists "moderation own read" on public.moderation_events;
create policy "moderation own read" on public.moderation_events for select to authenticated using(user_id=auth.uid() or public.is_staff());
drop policy if exists "presence signed read" on public.user_presence;
create policy "presence signed read" on public.user_presence for select to authenticated using(true);
drop policy if exists "presence own update" on public.user_presence;
create policy "presence own update" on public.user_presence for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

-- Public, non-sensitive illustration assets only. Never store verification captures here.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
 ('lovelink-stickers','lovelink-stickers',true,2097152,array['image/png']),
 ('lovelink-themes','lovelink-themes',true,8388608,array['image/png','image/jpeg','image/webp']),
 ('lovelink-public','lovelink-public',true,2097152,array['image/svg+xml','image/png','image/webp'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "public read lovelink assets" on storage.objects;
create policy "public read lovelink assets" on storage.objects for select to anon,authenticated
using(bucket_id in ('lovelink-stickers','lovelink-themes','lovelink-public'));
drop policy if exists "staff manage lovelink assets" on storage.objects;
create policy "staff manage lovelink assets" on storage.objects for all to authenticated
using(bucket_id in ('lovelink-stickers','lovelink-themes','lovelink-public') and public.is_staff())
with check(bucket_id in ('lovelink-stickers','lovelink-themes','lovelink-public') and public.is_staff());

-- Realtime is enabled for ephemeral messaging/presence by application phase.
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.user_presence;
exception when duplicate_object then null; when undefined_object then null; end $$;

commit;

-- After running: create the first admin safely by promoting your own profile from SQL Editor:
-- update public.profiles set role='admin' where id=(select id from auth.users where email='YOUR_LOGIN_EMAIL');
-- Never expose the service_role key in the browser.


-- Column-level privileges prevent clients from self-granting verification, staff role,
-- coins, trust score, counters, or moderation outcomes through profile updates.
revoke update on public.profiles from authenticated;
grant update(bio,country_code,language_code,age_range,private_profile,avatar_key) on public.profiles to authenticated;
revoke insert, update on public.face_verifications from authenticated;
grant insert(user_id) on public.face_verifications to authenticated;

-- A user can submit a liveness attempt, but only trusted server-side review logic
-- can change its outcome. The browser never writes a verified status.
drop policy if exists "verification own create" on public.face_verifications;
create policy "verification own create" on public.face_verifications
for insert to authenticated with check(user_id=auth.uid());

-- Avoid allowing the client to mint reward balances or moderation records directly.
revoke insert, update, delete on public.coin_transactions from authenticated;
revoke insert, update, delete on public.user_bans from authenticated;
revoke insert, update, delete on public.moderation_events from authenticated;
revoke insert, update, delete on public.gift_events from authenticated;
revoke insert, update, delete on public.user_missions from authenticated;
revoke insert, update, delete on public.user_badges from authenticated;

-- ---------------------------------------------------------------------------
-- Final page-supporting schema additions
-- Safe to re-run. This extends the core schema above without deleting user data.
-- ---------------------------------------------------------------------------

alter table public.user_preferences
  add column if not exists translation_language varchar(12) not null default 'off',
  add column if not exists profile_visibility text not null default 'public'
    check (profile_visibility in ('public','private')),
  add column if not exists sound_enabled boolean not null default true;

create table if not exists public.match_queue (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  talk_preference text not null default 'anyone' check (talk_preference in ('anyone','male','female')),
  country_filter char(2),
  age_filter text not null default 'any' check (age_filter in ('any','18-22','23-27','28-35','36+')),
  language_code varchar(12) not null default 'en',
  interests text[] not null default '{}',
  safe_mode boolean not null default true,
  queue_status text not null default 'waiting' check (queue_status in ('waiting','matched','cancelled')),
  queued_at timestamptz not null default now(),
  matched_chat_id uuid references public.chats(id) on delete set null
);
create index if not exists idx_match_queue_waiting on public.match_queue(queue_status,queued_at)
  where queue_status='waiting';

create table if not exists public.message_translations (
  message_id uuid not null references public.messages(id) on delete cascade,
  language_code varchar(12) not null,
  translated_text text not null,
  provider text not null default 'external',
  created_at timestamptz not null default now(),
  primary key(message_id,language_code)
);

create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  callee_id uuid not null references public.profiles(id) on delete cascade,
  call_type text not null check(call_type in ('voice','video')),
  status text not null default 'ringing' check(status in ('ringing','accepted','rejected','ended','missed','failed')),
  started_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  check(caller_id<>callee_id)
);
create index if not exists idx_call_sessions_chat_started on public.call_sessions(chat_id,started_at desc);

create table if not exists public.user_appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  ban_id uuid references public.user_bans(id) on delete set null,
  appeal_text varchar(2000) not null,
  status text not null default 'pending' check(status in ('pending','reviewing','accepted','rejected')),
  reviewer_id uuid references public.profiles(id) on delete set null,
  reviewer_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.saved_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  chat_id uuid references public.chats(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  note varchar(500),
  created_at timestamptz not null default now(),
  check(message_id is not null or nullif(trim(note),'') is not null)
);

create table if not exists public.user_notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  friend_requests boolean not null default true,
  messages boolean not null default true,
  gifts boolean not null default true,
  missions boolean not null default true,
  system_updates boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.match_queue enable row level security;
alter table public.message_translations enable row level security;
alter table public.call_sessions enable row level security;
alter table public.user_appeals enable row level security;
alter table public.saved_memories enable row level security;
alter table public.user_notification_preferences enable row level security;

drop policy if exists "match queue own" on public.match_queue;
create policy "match queue own" on public.match_queue for all to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());

drop policy if exists "translations chat members read" on public.message_translations;
create policy "translations chat members read" on public.message_translations for select to authenticated
  using(exists(select 1 from public.messages m where m.id=message_id and public.is_chat_member(m.chat_id)));

drop policy if exists "call sessions participants read" on public.call_sessions;
create policy "call sessions participants read" on public.call_sessions for select to authenticated
  using(caller_id=auth.uid() or callee_id=auth.uid() or public.is_staff());
drop policy if exists "call sessions caller create" on public.call_sessions;
create policy "call sessions caller create" on public.call_sessions for insert to authenticated
  with check(caller_id=auth.uid() and public.is_chat_member(chat_id));
drop policy if exists "call sessions participant update" on public.call_sessions;
create policy "call sessions participant update" on public.call_sessions for update to authenticated
  using(caller_id=auth.uid() or callee_id=auth.uid())
  with check(caller_id=auth.uid() or callee_id=auth.uid());

drop policy if exists "appeals own read" on public.user_appeals;
create policy "appeals own read" on public.user_appeals for select to authenticated
  using(user_id=auth.uid() or public.is_staff());
drop policy if exists "appeals own create" on public.user_appeals;
create policy "appeals own create" on public.user_appeals for insert to authenticated
  with check(user_id=auth.uid() and status='pending');
drop policy if exists "appeals staff update" on public.user_appeals;
create policy "appeals staff update" on public.user_appeals for update to authenticated
  using(public.is_staff()) with check(public.is_staff());

drop policy if exists "memories own manage" on public.saved_memories;
create policy "memories own manage" on public.saved_memories for all to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());

drop policy if exists "notification preferences own" on public.user_notification_preferences;
create policy "notification preferences own" on public.user_notification_preferences for all to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());

-- Seed the missions shown in the Rewards/Missions screen. Re-running updates
-- descriptive fields but never overwrites a user's progress or claim state.
insert into public.missions(code,title,description,reward_coins,target_count,active)
values
 ('complete_chat_1','First conversation','Complete one conversation.',10,1,true),
 ('complete_chats_3','Conversation starter','Complete three conversations.',25,3,true),
 ('make_friend_1','Make a friend','Become friends with one person.',30,1,true),
 ('send_gift_1','Share a gift','Send one gift to a friend.',15,1,true),
 ('daily_visit','Daily hello','Visit LoveLink today.',5,1,true)
on conflict(code) do update set title=excluded.title,description=excluded.description,
 reward_coins=excluded.reward_coins,target_count=excluded.target_count,active=excluded.active;

create or replace function public.join_matching_queue()
returns void language plpgsql security definer set search_path=public
as $$
declare p public.user_preferences;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if exists(select 1 from public.user_bans b where b.user_id=auth.uid()
    and b.starts_at<=now() and (b.permanent or b.ends_at is null or b.ends_at>now())) then
    raise exception 'Account is restricted from matching';
  end if;
  select * into p from public.user_preferences where user_id=auth.uid();
  insert into public.match_queue(user_id,talk_preference,country_filter,age_filter,
    language_code,interests,safe_mode,queue_status,queued_at,matched_chat_id)
  values(auth.uid(),coalesce(p.talk_preference,'anyone'),p.country_filter,
    coalesce(p.age_filter,'any'),coalesce(p.language_code,'en'),coalesce(p.interests,'{}'),
    coalesce(p.safe_mode,true),'waiting',now(),null)
  on conflict(user_id) do update set talk_preference=excluded.talk_preference,
    country_filter=excluded.country_filter,age_filter=excluded.age_filter,
    language_code=excluded.language_code,interests=excluded.interests,
    safe_mode=excluded.safe_mode,queue_status='waiting',queued_at=now(),matched_chat_id=null;
end $$;

create or replace function public.leave_matching_queue()
returns void language plpgsql security definer set search_path=public
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.match_queue set queue_status='cancelled' where user_id=auth.uid();
end $$;

create or replace function public.claim_mission(p_mission_id uuid)
returns integer language plpgsql security definer set search_path=public
as $$
declare v_reward integer; v_user_mission public.user_missions;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select um.* into v_user_mission from public.user_missions um
    where um.user_id=auth.uid() and um.mission_id=p_mission_id for update;
  if not found or v_user_mission.completed_at is null or v_user_mission.claimed_at is not null then
    raise exception 'Mission is not ready to claim';
  end if;
  select reward_coins into v_reward from public.missions where id=p_mission_id and active=true;
  if v_reward is null then raise exception 'Mission unavailable'; end if;
  update public.user_missions set claimed_at=now()
    where user_id=auth.uid() and mission_id=p_mission_id;
  update public.profiles set coins=coins+v_reward where id=auth.uid();
  insert into public.coin_transactions(user_id,amount,reason,reference_id)
    values(auth.uid(),v_reward,'mission',p_mission_id);
  return v_reward;
end $$;

revoke all on function public.join_matching_queue() from public;
revoke all on function public.leave_matching_queue() from public;
revoke all on function public.claim_mission(uuid) from public;
grant execute on function public.join_matching_queue() to authenticated;
grant execute on function public.leave_matching_queue() to authenticated;
grant execute on function public.claim_mission(uuid) to authenticated;

-- Prevent clients from inserting or changing wallet totals and mission rewards.
revoke insert, update, delete on public.match_queue from authenticated;
grant select on public.match_queue to authenticated;
revoke insert, update, delete on public.message_translations from authenticated;
revoke insert, update, delete on public.call_sessions from authenticated;
grant insert on public.call_sessions to authenticated;
grant update(status,answered_at,ended_at) on public.call_sessions to authenticated;
revoke update, delete on public.user_appeals from authenticated;
revoke insert, update, delete on public.saved_memories from authenticated;
grant select, insert, update, delete on public.saved_memories to authenticated;
grant select, insert, update, delete on public.user_notification_preferences to authenticated;

-- Note: real-time matchmaking, translation provider, WebRTC signalling/media,
-- server-side moderation, payments and age assurance still require trusted services.

