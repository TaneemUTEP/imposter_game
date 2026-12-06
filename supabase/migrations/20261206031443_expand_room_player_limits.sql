-- Expand the lobby and round roster from 4–8 to 3–10 players.
begin;

alter table public.room_members
  drop constraint room_members_seat_check,
  add constraint room_members_seat_check check (seat between 1 and 10);

alter table public.round_roles
  drop constraint round_roles_seat_check,
  add constraint round_roles_seat_check check (seat between 1 and 10);

-- Preserve the current RPC implementations while replacing only their roster bounds.
do $$
declare
  function_def text;
  updated_def text;
begin
  select pg_get_functiondef('public.start_round(uuid)'::regprocedure) into function_def;
  updated_def := regexp_replace(function_def,
    'generate_series\([[:space:]]*1[[:space:]]*,[[:space:]]*8[[:space:]]*\)',
    'generate_series(1,10)', 'g');
  updated_def := regexp_replace(updated_def,
    'not[[:space:]]+between[[:space:]]+4[[:space:]]+and[[:space:]]+8',
    'not between 3 and 10', 'gi');
  if updated_def = function_def
     or position('generate_series(1,10)' in updated_def) = 0
     or position('not between 3 and 10' in lower(updated_def)) = 0 then
    raise exception 'PLAYER_LIMIT_MIGRATION_PATTERN_MISSING: start_round';
  end if;
  execute updated_def;

  select pg_get_functiondef('public.join_room(text,text)'::regprocedure) into function_def;
  updated_def := regexp_replace(function_def,
    '>=[[:space:]]*8[[:space:]]+then[[:space:]]+raise exception ''ROOM_FULL''',
    '>=10 then raise exception ''ROOM_FULL''', 'gi');
  updated_def := regexp_replace(updated_def,
    'generate_series\([[:space:]]*1[[:space:]]*,[[:space:]]*8[[:space:]]*\)',
    'generate_series(1,10)', 'g');
  if updated_def = function_def
     or position('>=10 then raise exception ''ROOM_FULL''' in updated_def) = 0
     or position('generate_series(1,10)' in updated_def) = 0 then
    raise exception 'PLAYER_LIMIT_MIGRATION_PATTERN_MISSING: join_room';
  end if;
  execute updated_def;

  select pg_get_functiondef('public.submit_clue(uuid,text,bigint)'::regprocedure) into function_def;
  updated_def := regexp_replace(function_def,
    '\+[[:space:]]*8[[:space:]]*\)[[:space:]]*%[[:space:]]*8',
    '+ 10) % 10', 'g');
  if updated_def = function_def or position('+ 10) % 10' in updated_def) = 0 then
    raise exception 'PLAYER_LIMIT_MIGRATION_PATTERN_MISSING: submit_clue';
  end if;
  execute updated_def;
end $$;

commit;
