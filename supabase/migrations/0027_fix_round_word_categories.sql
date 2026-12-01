-- Keep category selection as a text array expression; ANY(subquery) would
-- compare text to text[] and prevent every new match from starting.
create or replace function public.start_round(p_room uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_room public.rooms; v_match uuid; v_round uuid; v_number int; v_word text; v_hint text; v_categories text[];
begin
  select * into v_room from public.rooms where id=p_room and status in ('lobby','active') for update;
  if v_room.id is null or v_room.host_id<>auth.uid() then raise exception 'HOST_REQUIRED'; end if;
  if exists(select 1 from public.rounds r join public.matches m on m.id=r.match_id where m.room_id=p_room and m.status='active' and r.phase not in ('results','aborted')) then raise exception 'ROUND_IN_PROGRESS'; end if;
  with slots as (select s as seat,row_number() over(order by s) rn from generate_series(1,8) s where not exists(select 1 from public.room_members rm where rm.room_id=p_room and rm.seat=s)),
  queued as (select w.user_id,w.ready,row_number() over(order by w.requested_at,w.user_id) rn from public.room_waitlist w where w.room_id=p_room)
  insert into public.room_members(room_id,user_id,seat,ready) select p_room,q.user_id,s.seat,q.ready from queued q join slots s using(rn) on conflict(room_id,user_id) do nothing;
  delete from public.room_waitlist w where w.room_id=p_room and exists(select 1 from public.room_members rm where rm.room_id=p_room and rm.user_id=w.user_id);
  if (select count(*) from public.room_members where room_id=p_room) not between 4 and 8 then raise exception 'ROOM_SIZE_INVALID'; end if;
  if v_room.imposter_count=2 and (select count(*) from public.room_members where room_id=p_room)<5 then raise exception 'TOO_FEW_PLAYERS_FOR_TWO_IMPOSTERS'; end if;
  if exists(select 1 from public.room_members where room_id=p_room and not ready) then raise exception 'PLAYERS_NOT_READY'; end if;
  select id into v_match from public.matches where room_id=p_room and status='active' for update;
  if v_match is null then
    insert into public.matches(room_id,scoring_mode,imposter_count,word_categories,word_pack_ids)
    values(p_room,v_room.scoring_mode,v_room.imposter_count,v_room.enabled_categories,v_room.enabled_pack_ids) returning id into v_match;
  end if;
  select word_categories into v_categories from public.matches where id=v_match;
  if not exists(select 1 from public.match_word_pool where match_id=v_match) then
    insert into public.match_word_pool(match_id,normalized_word,word,hint)
      select v_match,public.normalize_game_word(w.word),w.word,w.hint from public.word_pairs w where w.category=any(v_categories)
      union
      select v_match,public.normalize_game_word(e.word),e.word,e.hint from public.matches m cross join unnest(m.word_pack_ids) p(id) join public.word_pack_entries e on e.pack_id=p.id where m.id=v_match
      on conflict(match_id,normalized_word) do nothing;
  end if;
  select p.word,p.hint into v_word,v_hint from public.match_word_pool p where p.match_id=v_match and not exists(select 1 from public.rounds oldr join public.round_secrets oldsec on oldsec.round_id=oldr.id where oldr.match_id=v_match and public.normalize_game_word(oldsec.secret_word)=p.normalized_word) order by random() limit 1;
  if v_word is null then select word,hint into v_word,v_hint from public.match_word_pool where match_id=v_match order by random() limit 1; end if;
  if v_word is null then raise exception 'WORD_POOL_EMPTY'; end if;
  select coalesce(max(round_number),0)+1 into v_number from public.rounds where match_id=v_match;
  insert into public.rounds(match_id,room_id,round_number,starting_user) select v_match,p_room,v_number,user_id from public.room_members where room_id=p_room order by random() limit 1 returning id into v_round;
  insert into public.round_roles(round_id,user_id,is_imposter,seat,display_name) select v_round,rm.user_id,false,rm.seat,p.display_name from public.room_members rm join public.profiles p on p.id=rm.user_id where rm.room_id=p_room;
  with chosen as(select user_id from public.round_roles where round_id=v_round order by random() limit(select imposter_count from public.matches where id=v_match)) update public.round_roles rr set is_imposter=true from chosen c where rr.round_id=v_round and rr.user_id=c.user_id;
  insert into public.round_secrets(round_id,secret_word,hint) values(v_round,v_word,v_hint);
  update public.room_members set ready=false where room_id=p_room;
  update public.rooms set status='active' where id=p_room;
  return v_round;
end $$;

revoke all on function public.start_round(uuid) from public,anon;
grant execute on function public.start_round(uuid) to authenticated;
