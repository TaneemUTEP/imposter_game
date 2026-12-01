-- Close rooms after an hour without a live member heartbeat while retaining match history.
create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.expire_inactive_rooms()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  expired_room_ids uuid[];
  expired_count integer;
begin
  with expired as (
    select r.id
    from public.rooms r
    where r.status <> 'closed'
      and not exists (
        select 1 from public.room_members m
        where m.room_id = r.id and m.last_seen_at >= now() - interval '1 hour'
      )
    for update skip locked
  )
  select array_agg(id) into expired_room_ids from expired;

  if coalesce(cardinality(expired_room_ids), 0) = 0 then
    return 0;
  end if;

  update public.rounds r
  set phase = 'aborted', version = version + 1
  from public.matches ma
  where ma.id = r.match_id
    and ma.room_id = any(expired_room_ids)
    and r.phase not in ('results', 'aborted');

  update public.rooms
  set status = 'closed', updated_at = now()
  where id = any(expired_room_ids) and status <> 'closed';

  get diagnostics expired_count = row_count;
  return expired_count;
end;
$$;

revoke all on function public.expire_inactive_rooms() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'expire-inactive-imposter-rooms') then
    perform cron.schedule(
      'expire-inactive-imposter-rooms',
      '* * * * *',
      'select public.expire_inactive_rooms()'
    );
  end if;
end;
$$;
