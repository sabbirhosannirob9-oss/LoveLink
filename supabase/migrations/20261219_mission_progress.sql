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

commit;
