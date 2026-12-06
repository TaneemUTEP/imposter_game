-- Full multiplayer match simulation against disposable local Auth users.
-- The outer transaction rolls back every fixture row when the test finishes.
begin;
select plan(35);

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, is_anonymous, created_at, updated_at)
values
  ('00000000-0000-4000-8000-000000000101','authenticated','authenticated','game-sim-1@example.test','{}','{}',true,now(),now()),
  ('00000000-0000-4000-8000-000000000102','authenticated','authenticated','game-sim-2@example.test','{}','{}',true,now(),now()),
  ('00000000-0000-4000-8000-000000000103','authenticated','authenticated','game-sim-3@example.test','{}','{}',true,now(),now()),
  ('00000000-0000-4000-8000-000000000104','authenticated','authenticated','game-sim-4@example.test','{}','{}',true,now(),now());

create temporary table game_sim (key text primary key, value text not null);
create function pg_temp.as_game_user(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub',p_user::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
end $$;

select pg_temp.as_game_user('00000000-0000-4000-8000-000000000101');
insert into game_sim values ('room_id',(public.create_room('Sim One','00000000-0000-4000-8000-000000000201')->>'room_id'));
select is((public.create_room('Sim One retry','00000000-0000-4000-8000-000000000201')->>'room_id'),
  (select value from game_sim where key='room_id'),'retrying room creation with the same command ID returns the original room');
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000102');
select public.join_room((select code from public.rooms where id=(select value::uuid from game_sim where key='room_id')),'Sim Two');
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000103');
select public.join_room((select code from public.rooms where id=(select value::uuid from game_sim where key='room_id')),'Sim Three');
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000104');
select public.join_room((select code from public.rooms where id=(select value::uuid from game_sim where key='room_id')),'Sim Four');

select pg_temp.as_game_user('00000000-0000-4000-8000-000000000101');
select public.update_room_settings((select value::uuid from game_sim where key='room_id'),'team'::public.scoring_mode,1::smallint,
  array['Object']::text[],'{}'::uuid[]);
select throws_ok(
  format('select public.update_room_settings(%L::uuid,''team''::public.scoring_mode,1::smallint,array[''Object'',''Kids'']::text[],''{}''::uuid[])',
    (select value from game_sim where key='room_id')),
  'P0001','CATEGORIES_INVALID','a room cannot enable two built-in packs at once');
do $$
declare player record; v_room uuid:=(select value::uuid from game_sim where key='room_id');
begin
  for player in select id from auth.users where email like 'game-sim-%@example.test' order by id loop
    perform pg_temp.as_game_user(player.id);
    perform public.set_ready(v_room,true);
  end loop;
end $$;
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000101');
insert into game_sim values ('round_id',public.start_round((select value::uuid from game_sim where key='room_id'))::text);
insert into game_sim values ('match_id',(select match_id::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')));
insert into game_sim values ('imposter_id',(select user_id::text from public.round_roles where round_id=(select value::uuid from game_sim where key='round_id') and is_imposter));

select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'roles','round begins with private role assignment');
select is((select count(*)::integer from public.round_roles where round_id=(select value::uuid from game_sim where key='round_id') and is_imposter),1,'exactly one role is assigned as imposter');
create temporary table private_role_checks (passed boolean not null);
do $$
declare player record; v_round uuid:=(select value::uuid from game_sim where key='round_id'); v_private jsonb;
begin
  for player in select user_id,is_imposter from public.round_roles where round_id=v_round order by seat loop
    perform pg_temp.as_game_user(player.user_id);
    v_private:=public.get_private_round(v_round);
    insert into private_role_checks values(
      v_private->>'is_imposter'=player.is_imposter::text and
      case when player.is_imposter then v_private ? 'hint' and not(v_private ? 'word')
           else v_private ? 'word' and not(v_private ? 'hint') end
    );
  end loop;
end $$;
select ok((select bool_and(passed) from private_role_checks),'each player gets only their role-appropriate private payload');

-- Everyone acknowledges their private role; clues then follow the server-selected circular order.
do $$
declare player record; v_round uuid:=(select value::uuid from game_sim where key='round_id');
begin
  for player in select user_id from public.round_roles where round_id=v_round order by seat loop
    perform pg_temp.as_game_user(player.user_id);
    perform public.acknowledge_role(v_round);
  end loop;
end $$;
select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'clues','all role acknowledgements begin the clue phase');

do $$
declare player record; v_round uuid:=(select value::uuid from game_sim where key='round_id'); version_no bigint;
begin
  for player in
    select rr.user_id from public.round_roles rr join public.rounds r on r.id=rr.round_id
    where rr.round_id=v_round
    order by ((rr.seat-(select start_role.seat from public.round_roles start_role where start_role.round_id=v_round and start_role.user_id=r.starting_user)+10)%10),rr.seat
  loop
    perform pg_temp.as_game_user(player.user_id);
    select version into version_no from public.rounds where id=v_round;
    perform public.submit_clue(v_round,'clue'||(select count(*)+1 from public.clues where round_id=v_round),version_no);
  end loop;
end $$;
select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'continue_vote','a clue pass asks whether players want another pass or are ready to vote');
select is((select count(*)::integer from public.clues where round_id=(select value::uuid from game_sim where key='round_id')),4,'every player submits one clue');

-- A suspect ballot stays locked until a strict majority chooses Reveal.
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000101');
select throws_ok(
  format('select public.submit_ballot(%L::uuid,array[]::uuid[],1)',(select value from game_sim where key='round_id')),
  'P0001','VOTING_LOCKED','players cannot cast suspect ballots before a reveal majority');
update public.rounds set deadline_at=now()-interval '1 second' where id=(select value::uuid from game_sim where key='round_id');
select is(public.advance_continuation((select value::uuid from game_sim where key='round_id')),'more','missing reveal choices never trigger an automatic reveal');
select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'clues','without a reveal majority the game opens another clue pass');
select is((select clue_pass from public.rounds where id=(select value::uuid from game_sim where key='round_id')),2,'the next clue pass is numbered correctly');

-- Match-wide normalized words cannot be reused, even by another player in a later pass.
select pg_temp.as_game_user((select starting_user from public.rounds where id=(select value::uuid from game_sim where key='round_id')));
select throws_ok(
  format('select public.submit_clue(%L::uuid,upper(%L::text),%L::bigint)',
    (select value from game_sim where key='round_id'),
    (select c.clue from public.clues c where c.round_id=(select value::uuid from game_sim where key='round_id') and c.user_id<>auth.uid() order by c.id limit 1),
    (select version from public.rounds where id=(select value::uuid from game_sim where key='round_id'))),
  'P0001','CLUE_ALREADY_USED','a case-insensitive clue used earlier in the match is rejected');

-- Complete a second clue pass. A tie on Reveal is not enough to unlock suspect voting.
do $$
declare player record; v_round uuid:=(select value::uuid from game_sim where key='round_id'); version_no bigint;
begin
  for player in
    select rr.user_id from public.round_roles rr join public.rounds r on r.id=rr.round_id
    where rr.round_id=v_round
    order by ((rr.seat-(select start_role.seat from public.round_roles start_role where start_role.round_id=v_round and start_role.user_id=r.starting_user)+10)%10),rr.seat
  loop
    perform pg_temp.as_game_user(player.user_id);
    select version into version_no from public.rounds where id=v_round;
    perform public.submit_clue(v_round,'pass2'||(select count(*)+1 from public.clues where round_id=v_round),version_no);
  end loop;
end $$;
select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'continue_vote','the second clue pass also waits for a majority decision');
do $$
declare player record; v_round uuid:=(select value::uuid from game_sim where key='round_id'); version_no bigint;
begin
  for player in select user_id,seat from public.round_roles where round_id=v_round order by seat loop
    perform pg_temp.as_game_user(player.user_id);
    select version into version_no from public.rounds where id=v_round;
    perform public.choose_more_clues(v_round,case when player.seat<=2 then 'reveal' else 'more' end,version_no);
  end loop;
end $$;
update public.rounds set deadline_at=now()-interval '1 second' where id=(select value::uuid from game_sim where key='round_id');
select is(public.advance_continuation((select value::uuid from game_sim where key='round_id')),'more','a tie on Reveal does not unlock suspect voting');
select is((select clue_pass from public.rounds where id=(select value::uuid from game_sim where key='round_id')),3,'a tie starts another clue pass');

-- A strict Reveal majority unlocks ballots; a minority may still prefer more clues.
do $$
declare player record; v_round uuid:=(select value::uuid from game_sim where key='round_id'); version_no bigint;
begin
  for player in
    select rr.user_id from public.round_roles rr join public.rounds r on r.id=rr.round_id
    where rr.round_id=v_round
    order by ((rr.seat-(select start_role.seat from public.round_roles start_role where start_role.round_id=v_round and start_role.user_id=r.starting_user)+10)%10),rr.seat
  loop
    perform pg_temp.as_game_user(player.user_id);
    select version into version_no from public.rounds where id=v_round;
    perform public.submit_clue(v_round,'pass3'||(select count(*)+1 from public.clues where round_id=v_round),version_no);
  end loop;
end $$;
select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'continue_vote','the third clue pass waits before voting');
do $$
declare player record; v_round uuid:=(select value::uuid from game_sim where key='round_id'); version_no bigint;
begin
  for player in select user_id,seat from public.round_roles where round_id=v_round order by seat loop
    perform pg_temp.as_game_user(player.user_id);
    select version into version_no from public.rounds where id=v_round;
    perform public.choose_more_clues(v_round,case when player.seat<=3 then 'reveal' else 'more' end,version_no);
  end loop;
end $$;
select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'continue_vote','continuation choices stay editable until the deadline');
update public.rounds set deadline_at=now()-interval '1 second' where id=(select value::uuid from game_sim where key='round_id');
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000101');
select is(public.advance_continuation((select value::uuid from game_sim where key='round_id')),'voting','a strict Reveal majority opens suspect voting');
select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'voting','suspect voting is available only after the Reveal majority');

-- Civilians can edit an initial wrong ballot; all final ballots identify the imposter.
do $$
declare player record; v_round uuid:=(select value::uuid from game_sim where key='round_id');
  imposter_id uuid:=(select value::uuid from game_sim where key='imposter_id');
  civilian_id uuid; decoy_id uuid; version_no bigint; first_civilian boolean:=true;
begin
  select user_id into civilian_id from public.round_roles where round_id=v_round and not is_imposter order by seat limit 1;
  select user_id into decoy_id from public.round_roles where round_id=v_round and not is_imposter and user_id<>civilian_id order by seat limit 1;
  for player in select user_id,is_imposter from public.round_roles where round_id=v_round order by seat loop
    perform pg_temp.as_game_user(player.user_id);
    select version into version_no from public.rounds where id=v_round;
    if player.user_id=civilian_id then
      perform public.submit_ballot(v_round,array[decoy_id],version_no);
      -- Simulate a retried request after a lost response using the old version.
      perform public.submit_ballot(v_round,array[decoy_id],version_no);
      perform public.submit_ballot(v_round,array[imposter_id],version_no);
    elsif player.is_imposter then
      perform public.submit_ballot(v_round,array[civilian_id],version_no);
    else
      perform public.submit_ballot(v_round,array[imposter_id],version_no);
    end if;
  end loop;
end $$;
select is((select count(distinct voter_id)::integer from public.ballots where round_id=(select value::uuid from game_sim where key='round_id')),4,'all four players cast a ballot');
select is((select count(*)::integer from public.ballots where round_id=(select value::uuid from game_sim where key='round_id')),4,'retries replace a ballot instead of duplicating its rows');
select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'reveal','all suspect ballots enter the timed roulette reveal');

-- Skip only the visual roulette delay; use the real reveal RPC and scoring finalizer.
update public.rounds set reveal_at=now()-interval '5 seconds' where id=(select value::uuid from game_sim where key='round_id');
select public.advance_reveal((select value::uuid from game_sim where key='round_id'));
select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'results','repeating reveal advancement is safe after a lost response');
select is((select phase::text from public.rounds where id=(select value::uuid from game_sim where key='round_id')),'results','reveal finalizes the round');
select is((select count(*)::integer from public.round_results where round_id=(select value::uuid from game_sim where key='round_id')),4,'results are saved for every player');
select is((select count(*)::integer from public.round_results where round_id=(select value::uuid from game_sim where key='round_id') and caught is true),1,'civilian majority catches the imposter');
select is((select count(*)::integer from public.round_results rr join public.round_roles role using(round_id,user_id) where rr.round_id=(select value::uuid from game_sim where key='round_id') and not role.is_imposter and rr.points_half_units=2),3,'team scoring awards one point to each civilian when all imposters are caught');
select is((select points_half_units from public.round_results where round_id=(select value::uuid from game_sim where key='round_id') and user_id=(select value::uuid from game_sim where key='imposter_id')),0,'caught imposter receives no team point');
select is(public.get_room_snapshot((select value::uuid from game_sim where key='room_id'))->'round'->>'phase','results','a fresh snapshot restores the latest phase after a missed realtime event');

select pg_temp.as_game_user('00000000-0000-4000-8000-000000000101');
select is(jsonb_array_length(public.finish_match((select value::uuid from game_sim where key='match_id'))),3,'match finish awards Perfect Read to each civilian');
select is((select status from public.matches where id=(select value::uuid from game_sim where key='match_id')),'finished','match is persisted as finished');
select is((select status from public.rooms where id=(select value::uuid from game_sim where key='room_id')),'lobby','room returns to the lobby for another match');

-- Clues are unique within a match, but may be reused in a separate match.
do $$
declare player record; v_room uuid:=(select value::uuid from game_sim where key='room_id');
begin
  for player in select id from auth.users where email like 'game-sim-%@example.test' order by id loop
    perform pg_temp.as_game_user(player.id);
    perform public.set_ready(v_room,true);
  end loop;
end $$;
select pg_temp.as_game_user('00000000-0000-4000-8000-000000000101');
insert into game_sim values ('next_round_id',public.start_round((select value::uuid from game_sim where key='room_id'))::text);
insert into game_sim values ('next_match_id',(select match_id::text from public.rounds where id=(select value::uuid from game_sim where key='next_round_id')));
select isnt((select value from game_sim where key='next_match_id'),(select value from game_sim where key='match_id'),'starting another game creates a fresh match');
do $$
declare player record; v_round uuid:=(select value::uuid from game_sim where key='next_round_id');
begin
  for player in select user_id from public.round_roles where round_id=v_round order by seat loop
    perform pg_temp.as_game_user(player.user_id);
    perform public.acknowledge_role(v_round);
  end loop;
end $$;
select pg_temp.as_game_user((select starting_user from public.rounds where id=(select value::uuid from game_sim where key='next_round_id')));
select lives_ok(format('select public.submit_clue(%L::uuid,%L::text,%L::bigint)',
  (select value from game_sim where key='next_round_id'),'clue1',
  (select version from public.rounds where id=(select value::uuid from game_sim where key='next_round_id'))),
  'a clue used in an earlier match can be used in a new match');

select * from finish();
rollback;
