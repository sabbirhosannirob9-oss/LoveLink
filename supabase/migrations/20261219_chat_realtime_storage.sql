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

commit;
