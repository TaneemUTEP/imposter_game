-- Exercise the one-hour room expiry against disposable local Auth and game rows.
begin;
select plan(4);

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, is_anonymous, created_at, updated_at)
values
  ('00000000-0000-4000-8000-000000000801','authenticated','authenticated','cleanup-old@example.test','{}','{}',true,now(),now()),
  ('00000000-0000-4000-8000-000000000802','authenticated','authenticated','cleanup-live@example.test','{}','{}',true,now(),now());

insert into public.rooms(id,code,host_id,status)
values
  ('00000000-0000-4000-8000-000000000811','CLEAN2','00000000-0000-4000-8000-000000000801','active'),
  ('00000000-0000-4000-8000-000000000812','CLEAN3','00000000-0000-4000-8000-000000000802','lobby');

insert into public.room_members(room_id,user_id,seat,last_seen_at)
values
  ('00000000-0000-4000-8000-000000000811','00000000-0000-4000-8000-000000000801',1,now()-interval '61 minutes'),
  ('00000000-0000-4000-8000-000000000812','00000000-0000-4000-8000-000000000802',1,now());

insert into public.matches(id,room_id,status)
values ('00000000-0000-4000-8000-000000000821','00000000-0000-4000-8000-000000000811','active');
insert into public.rounds(id,match_id,room_id,round_number,phase,starting_user)
values ('00000000-0000-4000-8000-000000000831','00000000-0000-4000-8000-000000000821','00000000-0000-4000-8000-000000000811',1,'roles','00000000-0000-4000-8000-000000000801');

select is(public.expire_inactive_rooms(),1,'expires only the inactive room');
select is((select status from public.rooms where id='00000000-0000-4000-8000-000000000811'),'closed','marks an inactive room closed');
select is((select phase::text from public.rounds where id='00000000-0000-4000-8000-000000000831'),'aborted','aborts its unfinished round');
select ok(
  exists(select 1 from public.matches where id='00000000-0000-4000-8000-000000000821')
  and (select status from public.rooms where id='00000000-0000-4000-8000-000000000812')='lobby',
  'retains match history and leaves a recently active room open'
);

select * from finish();
rollback;
