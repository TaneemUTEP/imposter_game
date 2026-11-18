-- Display names are returned through room snapshots. Direct profile reads are
-- limited to the caller and players who share a seated room with them.
drop policy if exists "profile read" on public.profiles;

create policy "profile read self or room peer"
on public.profiles
for select
to authenticated
using (
  id = auth.uid()
  or exists (
    select 1
    from public.room_members target
    where target.user_id = profiles.id
      and public.is_room_member(target.room_id)
  )
);
