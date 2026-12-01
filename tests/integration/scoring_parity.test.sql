-- Keep SQL outcomes aligned with the deterministic fixture in gameRules.test.js
-- and the reference-only JavaScript contract in server/contracts/game.js.
begin;
select plan(10);

create temporary table parity_players (seat smallint primary key, id uuid unique, name text, is_imposter boolean);
insert into parity_players values
  (1,'00000000-0000-4000-8000-000000001101','Parity A',true),
  (2,'00000000-0000-4000-8000-000000001102','Parity B',true),
  (3,'00000000-0000-4000-8000-000000001103','Parity C',false),
  (4,'00000000-0000-4000-8000-000000001104','Parity D',false),
  (5,'00000000-0000-4000-8000-000000001105','Parity E',false),
  (6,'00000000-0000-4000-8000-000000001106','Parity F',false),
  (7,'00000000-0000-4000-8000-000000001107','Parity G',false),
  (8,'00000000-0000-4000-8000-000000001108','Parity H',false);

insert into auth.users (id,aud,role,email,raw_app_meta_data,raw_user_meta_data,is_anonymous,created_at,updated_at)
select id,'authenticated','authenticated','parity-'||seat||'@example.test','{}','{}',true,now(),now()
from parity_players;
insert into public.profiles(id,display_name)
select id,name from parity_players on conflict(id) do update set display_name=excluded.display_name;

create temporary table parity_games (mode public.scoring_mode, room_id uuid, match_id uuid, round_id uuid);
insert into parity_games values
  ('team','00000000-0000-4000-8000-000000001201','00000000-0000-4000-8000-000000001301','00000000-0000-4000-8000-000000001401'),
  ('partial','00000000-0000-4000-8000-000000001202','00000000-0000-4000-8000-000000001302','00000000-0000-4000-8000-000000001402'),
  ('deception','00000000-0000-4000-8000-000000001203','00000000-0000-4000-8000-000000001303','00000000-0000-4000-8000-000000001403');

insert into public.rooms(id,code,host_id,status,scoring_mode,imposter_count)
select room_id,'SCR'||case mode when 'team' then 'ABC' when 'partial' then 'DEF' else 'GHA' end,
  (select id from parity_players where seat=1),'active',mode,2 from parity_games;
insert into public.room_members(room_id,user_id,seat)
select g.room_id,p.id,p.seat from parity_games g cross join parity_players p;
insert into public.matches(id,room_id,status,scoring_mode,imposter_count)
select match_id,room_id,'active',mode,2 from parity_games;
insert into public.rounds(id,match_id,room_id,round_number,phase,starting_user,reveal_at)
select round_id,match_id,room_id,1,'reveal',(select id from parity_players where seat=1),now()-interval '10 seconds'
from parity_games;
insert into public.round_roles(round_id,user_id,is_imposter,seat,display_name)
select g.round_id,p.id,p.is_imposter,p.seat,p.name from parity_games g cross join parity_players p;

with fixture_ballots(voter_seat,suspect_seat) as (values
  (1,2),(1,3),(2,1),(2,4),(3,1),(3,2),(4,1),(4,3),
  (5,1),(5,4),(6,1),(6,5),(7,2),(7,6),(8,3),(8,4)
)
insert into public.ballots(round_id,voter_id,suspect_id)
select g.round_id,voter.id,suspect.id
from parity_games g cross join fixture_ballots b
join parity_players voter on voter.seat=b.voter_seat
join parity_players suspect on suspect.seat=b.suspect_seat;

create function pg_temp.as_parity_user(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub',p_user::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
end $$;
select pg_temp.as_parity_user((select id from parity_players where seat=1));
select public.finalize_round(round_id) from parity_games order by mode;

select is((select array_agg(rr.points_half_units order by role.seat)
  from public.round_results rr join public.round_roles role using(round_id,user_id)
  where rr.round_id=(select round_id from parity_games where mode='team') and not role.is_imposter),
  array[0,0,0,0,0,0], 'team SQL scores match the shared JavaScript fixture when one imposter escapes');
select is((select array_agg(points_half_units order by role.seat)
  from public.round_results rr join public.round_roles role using(round_id,user_id)
  where rr.round_id=(select round_id from parity_games where mode='team') and role.is_imposter),
  array[0,2], 'team SQL scores caught and escaping imposters like the reference fixture');

select is((select array_agg(rr.points_half_units order by role.seat)
  from public.round_results rr join public.round_roles role using(round_id,user_id)
  where rr.round_id=(select round_id from parity_games where mode='partial') and not role.is_imposter),
  array[2,1,1,1,1,0], 'partial SQL scores match the JavaScript half-point fixture');
select is((select array_agg(points_half_units order by role.seat)
  from public.round_results rr join public.round_roles role using(round_id,user_id)
  where rr.round_id=(select round_id from parity_games where mode='partial') and role.is_imposter),
  array[0,2], 'partial SQL awards one point to the escaping imposter');

select is((select array_agg(rr.points_half_units order by role.seat)
  from public.round_results rr join public.round_roles role using(round_id,user_id)
  where rr.round_id=(select round_id from parity_games where mode='deception') and not role.is_imposter),
  array[2,1,1,1,1,0], 'deception SQL civilian scores match the JavaScript half-point fixture');
select is((select array_agg(points_half_units order by role.seat)
  from public.round_results rr join public.round_roles role using(round_id,user_id)
  where rr.round_id=(select round_id from parity_games where mode='deception') and role.is_imposter),
  array[0,8], 'deception SQL awards one point per fooled civilian');
select is((select array_agg(hits order by role.seat)
  from public.round_results rr join public.round_roles role using(round_id,user_id)
  where rr.round_id=(select round_id from parity_games where mode='team') and role.is_imposter),
  array[4,2], 'only civilian votes count toward catching either imposter');

select public.finalize_round(round_id) from parity_games order by mode;
select is((select count(*)::integer from public.round_results rr
  where rr.round_id=(select round_id from parity_games where mode='deception')),8,
  'repeated finalization leaves persisted scoring rows unchanged');
select is((select count(*)::integer from parity_games g join public.rounds r on r.id=g.round_id where r.phase='results'),3,
  'all three scoring modes reach the results phase');
select is((select count(*)::integer from public.round_results where round_id in (select round_id from parity_games)),24,
  'each mode persists exactly one result per player');

select * from finish();
rollback;
