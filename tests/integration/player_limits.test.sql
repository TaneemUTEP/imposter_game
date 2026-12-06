-- Verify the database accepts 3–10 players and rejects rosters outside that range.
begin;
select plan(6);

insert into auth.users (id,aud,role,email,raw_app_meta_data,raw_user_meta_data,is_anonymous,created_at,updated_at)
select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
  'authenticated','authenticated',format('player-limit-%s@example.test',n),'{}','{}',true,now(),now()
from generate_series(501,511) n;

create temporary table player_limit_rooms (name text primary key, room_id uuid not null, code text not null);
create temporary table player_limit_rounds (name text primary key, round_id uuid not null);
create function pg_temp.as_game_user(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub',p_user::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
end $$;

select pg_temp.as_game_user('00000000-0000-4000-8000-000000000501');
do $$
declare created jsonb;
begin
  created:=public.create_room('Small room','00000000-0000-4000-8000-000000000601');
  insert into player_limit_rooms values('small',(created->>'room_id')::uuid,created->>'code');
end $$;

select pg_temp.as_game_user('00000000-0000-4000-8000-000000000502');
select public.join_room((select code from player_limit_rooms where name='small'),'Player Two');
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000501');
select public.set_ready((select room_id from player_limit_rooms where name='small'),true);
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000502');
select public.set_ready((select room_id from player_limit_rooms where name='small'),true);
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000501');
select throws_ok(
  format('select public.start_round(%L::uuid)',(select room_id from player_limit_rooms where name='small')),
  'P0001','ROOM_SIZE_INVALID','two players cannot start a round');

select pg_temp.as_game_user('00000000-0000-4000-8000-000000000503');
select public.join_room((select code from player_limit_rooms where name='small'),'Player Three');
select public.set_ready((select room_id from player_limit_rooms where name='small'),true);
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000501');
insert into player_limit_rounds
select 'three',public.start_round((select room_id from player_limit_rooms where name='small'));
select ok((select count(*)=3 from public.round_roles where round_id=(select round_id from player_limit_rounds where name='three')),
  'three players can start a round');

do $$
declare created jsonb;
begin
  created:=public.create_room('Large room','00000000-0000-4000-8000-000000000602');
  insert into player_limit_rooms values('large',(created->>'room_id')::uuid,created->>'code');
end $$;

do $$
declare n int; user_id uuid;
begin
  for n in 502..510 loop
    user_id:=('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;
    perform pg_temp.as_game_user(user_id);
    perform public.join_room((select code from player_limit_rooms where name='large'),format('Player %s',n));
  end loop;
end $$;
select is((select count(*)::integer from public.room_members where room_id=(select room_id from player_limit_rooms where name='large')),10,
  'a room can hold ten players');
select is((select max(seat)::integer from public.room_members where room_id=(select room_id from player_limit_rooms where name='large')),10,
  'the tenth player receives seat ten');
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000511');
select throws_ok(
  format('select public.join_room(%L,%L)',(select code from player_limit_rooms where name='large'),'Overflow Player'),
  'P0001','ROOM_FULL','an eleventh player is rejected');

do $$
declare n int; user_id uuid;
begin
  for n in 501..510 loop
    user_id:=('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;
    perform pg_temp.as_game_user(user_id);
    perform public.set_ready((select room_id from player_limit_rooms where name='large'),true);
  end loop;
end $$;
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000501');
insert into player_limit_rounds
select 'ten',public.start_round((select room_id from player_limit_rooms where name='large'));
select ok((select count(*)=10 and max(seat)=10 from public.round_roles where round_id=(select round_id from player_limit_rounds where name='ten')),
  'ten-player round roles preserve all ten seats');

select * from finish();
rollback;
