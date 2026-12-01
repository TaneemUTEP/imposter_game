-- Exercise stale-host recovery, heartbeat retries, active-round departure, and
-- reconnect-style snapshots without depending on realtime delivery.
begin;
select plan(11);

insert into auth.users (id,aud,role,email,raw_app_meta_data,raw_user_meta_data,is_anonymous,created_at,updated_at)
values
  ('00000000-0000-4000-8000-000000001501','authenticated','authenticated','recovery-1@example.test','{}','{}',true,now(),now()),
  ('00000000-0000-4000-8000-000000001502','authenticated','authenticated','recovery-2@example.test','{}','{}',true,now(),now()),
  ('00000000-0000-4000-8000-000000001503','authenticated','authenticated','recovery-3@example.test','{}','{}',true,now(),now()),
  ('00000000-0000-4000-8000-000000001504','authenticated','authenticated','recovery-4@example.test','{}','{}',true,now(),now());
insert into public.profiles(id,display_name) values
  ('00000000-0000-4000-8000-000000001501','Recovery One'),
  ('00000000-0000-4000-8000-000000001502','Recovery Two'),
  ('00000000-0000-4000-8000-000000001503','Recovery Three'),
  ('00000000-0000-4000-8000-000000001504','Recovery Four')
on conflict(id) do update set display_name=excluded.display_name;

insert into public.rooms(id,code,host_id,status)
values
  ('00000000-0000-4000-8000-000000001511','RECV2A','00000000-0000-4000-8000-000000001501','lobby'),
  ('00000000-0000-4000-8000-000000001512','RECV2B','00000000-0000-4000-8000-000000001503','active'),
  ('00000000-0000-4000-8000-000000001531','HSTLV2','00000000-0000-4000-8000-000000001501','active');
insert into public.room_members(room_id,user_id,seat,last_seen_at,joined_at)
values
  ('00000000-0000-4000-8000-000000001511','00000000-0000-4000-8000-000000001501',1,now()-interval '3 minutes',now()-interval '3 minutes'),
  ('00000000-0000-4000-8000-000000001511','00000000-0000-4000-8000-000000001502',2,now(),now()-interval '2 minutes'),
  ('00000000-0000-4000-8000-000000001512','00000000-0000-4000-8000-000000001503',1,now(),now()-interval '1 minute'),
  ('00000000-0000-4000-8000-000000001512','00000000-0000-4000-8000-000000001504',2,now(),now()),
  ('00000000-0000-4000-8000-000000001531','00000000-0000-4000-8000-000000001501',1,now(),now()-interval '1 minute'),
  ('00000000-0000-4000-8000-000000001531','00000000-0000-4000-8000-000000001502',2,now(),now());

insert into public.matches(id,room_id,status)
values ('00000000-0000-4000-8000-000000001521','00000000-0000-4000-8000-000000001512','active');
insert into public.rounds(id,match_id,room_id,round_number,phase,starting_user)
values ('00000000-0000-4000-8000-000000001531','00000000-0000-4000-8000-000000001521','00000000-0000-4000-8000-000000001512',1,'clues','00000000-0000-4000-8000-000000001503');
insert into public.round_roles(round_id,user_id,is_imposter,seat,display_name)
values
  ('00000000-0000-4000-8000-000000001531','00000000-0000-4000-8000-000000001503',true,1,'Recovery Three'),
  ('00000000-0000-4000-8000-000000001531','00000000-0000-4000-8000-000000001504',false,2,'Recovery Four');
insert into public.matches(id,room_id,status)
values ('00000000-0000-4000-8000-000000001541','00000000-0000-4000-8000-000000001531','active');
insert into public.rounds(id,match_id,room_id,round_number,phase,starting_user)
values ('00000000-0000-4000-8000-000000001551','00000000-0000-4000-8000-000000001541','00000000-0000-4000-8000-000000001531',1,'clues','00000000-0000-4000-8000-000000001501');

create function pg_temp.as_recovery_user(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub',p_user::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
end $$;

select pg_temp.as_recovery_user('00000000-0000-4000-8000-000000001502');
select public.reconcile_room('00000000-0000-4000-8000-000000001511');
select is((select host_id from public.rooms where id='00000000-0000-4000-8000-000000001511'),
  '00000000-0000-4000-8000-000000001502'::uuid,'a live member takes over from a stale host');
select public.heartbeat_room('00000000-0000-4000-8000-000000001511');
select public.reconcile_room('00000000-0000-4000-8000-000000001511');
select is((select disconnected_at from public.room_members where room_id='00000000-0000-4000-8000-000000001511' and user_id='00000000-0000-4000-8000-000000001502'),
  null::timestamptz,'a retried heartbeat keeps the active member connected');
select is((select count(*)::integer from public.room_members where room_id='00000000-0000-4000-8000-000000001511'),2,
  'repeated heartbeat and reconciliation do not duplicate membership');

select pg_temp.as_recovery_user('00000000-0000-4000-8000-000000001504');
select public.leave_room('00000000-0000-4000-8000-000000001512');
select is((select phase::text from public.rounds where id='00000000-0000-4000-8000-000000001531'),'aborted',
  'a player leaving during an active round aborts it');
select ok(not exists(select 1 from public.room_members where room_id='00000000-0000-4000-8000-000000001512' and user_id='00000000-0000-4000-8000-000000001504'),
  'the departing player is removed from the room');
select is((select status from public.rooms where id='00000000-0000-4000-8000-000000001512'),'lobby',
  'room returns to the lobby after the active round is aborted');

select pg_temp.as_recovery_user('00000000-0000-4000-8000-000000001501');
select public.leave_room('00000000-0000-4000-8000-000000001531');
select is((select host_id from public.rooms where id='00000000-0000-4000-8000-000000001531'),
  '00000000-0000-4000-8000-000000001502'::uuid,'a departing host transfers the room to a remaining member');
select ok(not exists(select 1 from public.room_members where room_id='00000000-0000-4000-8000-000000001531' and user_id='00000000-0000-4000-8000-000000001501'),
  'the departing host is removed from room membership');
select is((select phase::text from public.rounds where id='00000000-0000-4000-8000-000000001551'),'aborted',
  'a host leaving during a round aborts the active round');
select is((select status from public.rooms where id='00000000-0000-4000-8000-000000001531'),'lobby',
  'the host departure leaves its room ready for a new round');

select pg_temp.as_recovery_user('00000000-0000-4000-8000-000000001503');
select is(public.get_room_snapshot('00000000-0000-4000-8000-000000001512')->'round'->>'phase','aborted',
  'a fresh snapshot restores the authoritative phase after a missed realtime event');

select * from finish();
rollback;
