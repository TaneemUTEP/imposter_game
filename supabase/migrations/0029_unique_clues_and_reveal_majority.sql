-- Keep clues unique across each match and require a reveal majority before suspect voting.

create table public.match_clue_words (
  match_id uuid not null references public.matches(id) on delete cascade,
  normalized_word text not null check (normalized_word <> ''),
  primary key (match_id, normalized_word)
);

alter table public.match_clue_words enable row level security;
revoke all on table public.match_clue_words from public, anon, authenticated;

-- Reserve words already used in historical matches without changing their clue rows.
insert into public.match_clue_words(match_id, normalized_word)
select distinct r.match_id, public.normalize_game_word(c.clue)
from public.clues c
join public.rounds r on r.id = c.round_id
where public.normalize_game_word(c.clue) <> ''
on conflict do nothing;

create or replace function public.submit_clue(p_round uuid, p_clue text, p_version bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare r public.rounds; expected uuid; normalized text;
begin
  select * into r from public.rounds where id = p_round for update;
  if r.phase <> 'clues' then raise exception 'ROUND_PHASE_INVALID'; end if;
  if not exists(select 1 from public.round_roles where round_id = p_round and user_id = auth.uid()) then
    raise exception 'NOT_A_PARTICIPANT';
  end if;
  if r.version <> p_version then raise exception 'STALE_STATE'; end if;

  select user_id into expected
  from public.round_roles
  where round_id = p_round
  order by ((seat - (select seat from public.round_roles where round_id = p_round and user_id = r.starting_user) + 8) % 8), seat
  offset (select count(*) from public.clues where round_id = p_round and clue_pass = r.clue_pass)
  limit 1;
  if expected <> auth.uid() then raise exception 'NOT_YOUR_TURN'; end if;
  if char_length(trim(p_clue)) not between 1 and 30
     or trim(p_clue) ~ '[[:space:]]'
     or p_clue ~* '(https?://|www\.|[[:alnum:]._-]+\.(com|net|org|io|app)(/|$))' then
    raise exception 'CLUE_INVALID';
  end if;

  normalized := public.normalize_game_word(p_clue);
  if normalized = '' or normalized = public.normalize_game_word(
    (select secret_word from public.round_secrets where round_id = p_round)
  ) then
    raise exception 'CLUE_REVEALS_WORD';
  end if;

  -- The unique match/word key also handles two clue requests racing each other.
  begin
    insert into public.match_clue_words(match_id, normalized_word)
    values (r.match_id, normalized);
  exception when unique_violation then
    raise exception 'CLUE_ALREADY_USED';
  end;

  insert into public.clues(round_id, clue_pass, user_id, clue)
  values (p_round, r.clue_pass, auth.uid(), trim(p_clue));
  update public.rounds set version = version + 1 where id = p_round returning version into r.version;

  if (select count(*) from public.clues where round_id = p_round and clue_pass = r.clue_pass)
     = (select count(*) from public.round_roles where round_id = p_round) then
    update public.rounds
    set phase = 'continue_vote', deadline_at = now() + interval '15 seconds', version = version + 1
    where id = p_round returning version into r.version;
  end if;
  return r.version;
end $$;

create or replace function public.submit_ballot(p_round uuid, p_suspects uuid[], p_version bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare r public.rounds; k int; n int;
begin
  select * into r from public.rounds where id = p_round for update;
  if r.id is null or r.phase <> 'voting' then raise exception 'VOTING_LOCKED'; end if;
  if not exists(select 1 from public.round_roles where round_id = p_round and user_id = auth.uid()) then
    raise exception 'NOT_A_PARTICIPANT';
  end if;
  select imposter_count into k from public.matches where id = r.match_id;
  if coalesce(cardinality(p_suspects), 0) <> k
     or (select count(distinct x) from unnest(p_suspects) x) <> k then
    raise exception 'BALLOT_INVALID';
  end if;
  if auth.uid() = any(p_suspects)
     or exists(select 1 from unnest(p_suspects) x where not exists(
       select 1 from public.round_roles where round_id = p_round and user_id = x
     )) then
    raise exception 'BALLOT_INVALID';
  end if;

  delete from public.ballots where round_id = p_round and voter_id = auth.uid();
  insert into public.ballots(round_id, voter_id, suspect_id)
  select p_round, auth.uid(), x from unnest(p_suspects) x;
  select count(distinct voter_id) into n from public.ballots where round_id = p_round;

  if n = (select count(*) from public.round_roles where round_id = p_round) then
    update public.rounds
    set phase = 'reveal', reveal_at = now(), deadline_at = null, version = version + 1
    where id = p_round returning version into r.version;
  else
    update public.rounds set version = version + 1 where id = p_round returning version into r.version;
  end if;
  return r.version;
end $$;

create or replace function public.advance_continuation(p_round uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare r public.rounds; n int; reveal_count int;
begin
  select * into r from public.rounds where id = p_round for update;
  if not exists(select 1 from public.round_roles where round_id = p_round and user_id = auth.uid()) then
    raise exception 'NOT_A_PARTICIPANT';
  end if;
  if r.phase <> 'continue_vote' then return r.phase::text; end if;
  if r.deadline_at is null or now() < r.deadline_at then raise exception 'DEADLINE_NOT_REACHED'; end if;

  select count(*) into n from public.round_roles where round_id = p_round;
  select count(*) into reveal_count
  from public.continuation_votes where round_id = p_round and choice = 'reveal';

  -- Old in-flight rounds may already have ballots; clear them before the new vote gate.
  delete from public.ballots where round_id = p_round;
  delete from public.continuation_votes where round_id = p_round;

  if reveal_count > n / 2 then
    update public.rounds set phase = 'voting', deadline_at = null, version = version + 1 where id = p_round;
    return 'voting';
  end if;

  update public.rounds
  set phase = 'clues', clue_pass = clue_pass + 1, deadline_at = null, version = version + 1,
      starting_user = (select user_id from public.round_roles where round_id = p_round order by random() limit 1)
  where id = p_round;
  return 'more';
end $$;

revoke all on function public.submit_clue(uuid, text, bigint), public.submit_ballot(uuid, uuid[], bigint),
  public.advance_continuation(uuid) from public;
grant execute on function public.submit_clue(uuid, text, bigint), public.submit_ballot(uuid, uuid[], bigint),
  public.advance_continuation(uuid) to authenticated;
