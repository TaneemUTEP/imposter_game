-- Packs and match pools contain secret answers, so clients use RPCs only.
create table public.word_packs (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  status text not null default 'private' check (status in ('private','pending','public','under_review','rejected')),
  share_token uuid unique,
  review_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.word_pack_entries (
  id bigint generated always as identity primary key,
  pack_id uuid not null references public.word_packs(id) on delete cascade,
  sort_order smallint not null check (sort_order between 1 and 200),
  word text not null check (char_length(btrim(word)) between 1 and 80),
  hint text not null check (char_length(btrim(hint)) between 1 and 160),
  unique (pack_id, sort_order),
  check (public.normalize_game_word(word) <> '' and position(public.normalize_game_word(word) in public.normalize_game_word(hint)) = 0)
);
create unique index word_pack_entries_normalized_unique
  on public.word_pack_entries(pack_id, public.normalize_game_word(word));

create table public.word_pack_reports (
  id bigint generated always as identity primary key,
  pack_id uuid not null references public.word_packs(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('inappropriate','spam','misleading','other')),
  created_at timestamptz not null default now(),
  unique (pack_id, reporter_id)
);

-- The chosen word set is copied into a private per-match pool at match start.
create table public.match_word_pool (
  match_id uuid not null references public.matches(id) on delete cascade,
  normalized_word text not null,
  word text not null,
  hint text not null,
  primary key (match_id, normalized_word)
);

alter table public.word_packs enable row level security;
alter table public.word_pack_entries enable row level security;
alter table public.word_pack_reports enable row level security;
alter table public.match_word_pool enable row level security;
revoke all on public.word_packs, public.word_pack_entries, public.word_pack_reports, public.match_word_pool
  from public, anon, authenticated;

alter table public.rooms add column enabled_pack_ids uuid[] not null default '{}'::uuid[];
alter table public.matches add column word_pack_ids uuid[] not null default '{}'::uuid[];
alter table public.rooms drop constraint rooms_categories_check;
alter table public.rooms add constraint rooms_word_sources_check check (
  cardinality(enabled_categories) between 0 and 6
  and enabled_categories <@ array['Food','Animals','Places','Objects','Nature','Activities']::text[]
  and cardinality(enabled_pack_ids) <= 10
  and cardinality(enabled_categories) + cardinality(enabled_pack_ids) >= 1
);
alter table public.matches drop constraint matches_categories_check;
alter table public.matches add constraint matches_word_sources_check check (
  cardinality(word_categories) between 0 and 6
  and word_categories <@ array['Food','Animals','Places','Objects','Nature','Activities']::text[]
  and cardinality(word_pack_ids) <= 10
  and cardinality(word_categories) + cardinality(word_pack_ids) >= 1
);

create or replace function public.list_word_packs(p_search text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if char_length(coalesce(p_search,'')) > 60 then raise exception 'SEARCH_TOO_LONG'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.name,'status',p.status,
    'entry_count',(select count(*) from public.word_pack_entries e where e.pack_id=p.id),
    'is_owner',p.owner_id=auth.uid(),'share_enabled',p.owner_id=auth.uid() and p.share_token is not null
  ) order by (p.owner_id=auth.uid()) desc,p.name),'[]'::jsonb)
  into result from public.word_packs p
  where (p.owner_id=auth.uid() or p.status='public')
    and (coalesce(trim(p_search),'')='' or p.name ilike '%'||trim(p_search)||'%');
  return result;
end $$;

create or replace function public.get_word_pack(p_pack uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare pack_row public.word_packs;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'ACCOUNT_REQUIRED'; end if;
  select * into pack_row from public.word_packs p where p.id=p_pack and p.owner_id=auth.uid();
  if pack_row.id is null then raise exception 'PACK_NOT_FOUND'; end if;
  return jsonb_build_object('id',pack_row.id,'name',pack_row.name,'status',pack_row.status,
    'share_enabled',pack_row.share_token is not null,
    'entries',(select coalesce(jsonb_agg(jsonb_build_object('word',e.word,'hint',e.hint) order by e.sort_order),'[]'::jsonb)
      from public.word_pack_entries e where e.pack_id=p_pack));
end $$;

create or replace function public.save_word_pack(p_pack uuid,p_name text,p_entries jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_pack_id uuid; v_status text; v_count integer;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'ACCOUNT_REQUIRED'; end if;
  if char_length(btrim(coalesce(p_name,''))) not between 1 and 40 then raise exception 'PACK_NAME_INVALID'; end if;
  if jsonb_typeof(p_entries) is distinct from 'array' then raise exception 'PACK_ENTRIES_INVALID'; end if;
  v_count:=jsonb_array_length(p_entries);
  if v_count>200 then raise exception 'PACK_TOO_MANY_ENTRIES'; end if;
  if exists(select 1 from jsonb_array_elements(p_entries) e where
    jsonb_typeof(e) is distinct from 'object' or jsonb_typeof(e->'word') is distinct from 'string'
    or jsonb_typeof(e->'hint') is distinct from 'string') then raise exception 'PACK_ENTRIES_INVALID'; end if;
  if exists(select 1 from jsonb_array_elements(p_entries) e where
    char_length(btrim(e->>'word')) not between 1 and 80 or char_length(btrim(e->>'hint')) not between 1 and 160
    or public.normalize_game_word(e->>'word')=''
    or position(public.normalize_game_word(e->>'word') in public.normalize_game_word(e->>'hint'))>0) then
    raise exception 'PACK_ENTRY_INVALID';
  end if;
  if exists(select 1 from (select public.normalize_game_word(e->>'word') normalized
    from jsonb_array_elements(p_entries) e group by public.normalize_game_word(e->>'word') having count(*)>1) duplicates) then
    raise exception 'PACK_WORD_DUPLICATE';
  end if;

  if p_pack is null then
    insert into public.word_packs(owner_id,name) values(auth.uid(),btrim(p_name)) returning id into v_pack_id;
  else
    select p.id,p.status into v_pack_id,v_status from public.word_packs p
      where p.id=p_pack and p.owner_id=auth.uid() for update;
    if v_pack_id is null then raise exception 'PACK_NOT_FOUND'; end if;
    update public.word_packs set name=btrim(p_name),
      status=case when v_status in ('public','under_review','rejected') then 'pending' else v_status end,
      share_token=case when v_status in ('public','under_review','rejected') then null else share_token end,
      updated_at=now() where id=v_pack_id;
    delete from public.word_pack_entries e where e.pack_id=v_pack_id;
  end if;
  insert into public.word_pack_entries(pack_id,sort_order,word,hint)
    select v_pack_id,e.ordinality::smallint,btrim(e.value->>'word'),btrim(e.value->>'hint')
    from jsonb_array_elements(p_entries) with ordinality e(value,ordinality);
  select status into v_status from public.word_packs where id=v_pack_id;
  return jsonb_build_object('id',v_pack_id,'name',btrim(p_name),'status',v_status,'entry_count',v_count);
end $$;

create or replace function public.delete_word_pack(p_pack uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'ACCOUNT_REQUIRED'; end if;
  delete from public.word_packs where id=p_pack and owner_id=auth.uid();
  if not found then raise exception 'PACK_NOT_FOUND'; end if;
end $$;

create or replace function public.submit_word_pack(p_pack uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare pack_row public.word_packs;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'ACCOUNT_REQUIRED'; end if;
  select * into pack_row from public.word_packs where id=p_pack and owner_id=auth.uid() for update;
  if pack_row.id is null then raise exception 'PACK_NOT_FOUND'; end if;
  if pack_row.status='public' then return 'public'; end if;
  if pack_row.status not in ('private','rejected') then raise exception 'PACK_REVIEW_IN_PROGRESS'; end if;
  if (select count(*) from public.word_pack_entries where pack_id=p_pack)<10 then raise exception 'PACK_NEEDS_TEN_PAIRS'; end if;
  update public.word_packs set status='pending',review_note=null,updated_at=now() where id=p_pack;
  return 'pending';
end $$;

create or replace function public.set_word_pack_share(p_pack uuid,p_enabled boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare pack_row public.word_packs; token uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'ACCOUNT_REQUIRED'; end if;
  select * into pack_row from public.word_packs where id=p_pack and owner_id=auth.uid() for update;
  if pack_row.id is null then raise exception 'PACK_NOT_FOUND'; end if;
  if p_enabled and pack_row.status not in ('private','public') then raise exception 'PACK_NOT_SHAREABLE'; end if;
  if p_enabled and (select count(*) from public.word_pack_entries where pack_id=p_pack)<10 then raise exception 'PACK_NEEDS_TEN_PAIRS'; end if;
  token:=case when p_enabled then coalesce(pack_row.share_token,pg_catalog.gen_random_uuid()) else null end;
  update public.word_packs set share_token=token,updated_at=now() where id=p_pack;
  return token;
end $$;

-- A share link reveals metadata only. Copying is a server-side operation.
create or replace function public.get_shared_word_pack(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare pack_row public.word_packs;
begin
  select * into pack_row from public.word_packs p where p.share_token=p_token and p.status in ('private','public');
  if pack_row.id is null then raise exception 'SHARED_PACK_NOT_FOUND'; end if;
  return jsonb_build_object('name',pack_row.name,'status',pack_row.status,
    'entry_count',(select count(*) from public.word_pack_entries e where e.pack_id=pack_row.id));
end $$;

create or replace function public.copy_shared_word_pack(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare source_row public.word_packs; copied_id uuid; copied_name text;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'ACCOUNT_REQUIRED'; end if;
  select * into source_row from public.word_packs p where p.share_token=p_token and p.status in ('private','public');
  if source_row.id is null then raise exception 'SHARED_PACK_NOT_FOUND'; end if;
  copied_name:=left(source_row.name||' copy',40);
  insert into public.word_packs(owner_id,name) values(auth.uid(),copied_name) returning id into copied_id;
  insert into public.word_pack_entries(pack_id,sort_order,word,hint)
    select copied_id,e.sort_order,e.word,e.hint from public.word_pack_entries e where e.pack_id=source_row.id;
  return jsonb_build_object('id',copied_id,'name',copied_name,
    'entry_count',(select count(*) from public.word_pack_entries where pack_id=copied_id));
end $$;

create or replace function public.report_word_pack(p_pack uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_reason not in ('inappropriate','spam','misleading','other') then raise exception 'REPORT_REASON_INVALID'; end if;
  if not exists(select 1 from public.word_packs p where p.id=p_pack and p.owner_id<>auth.uid() and p.status in ('public','under_review')) then
    raise exception 'PACK_NOT_REPORTABLE';
  end if;
  insert into public.word_pack_reports(pack_id,reporter_id,reason) values(p_pack,auth.uid(),p_reason)
    on conflict(pack_id,reporter_id) do nothing;
  update public.word_packs set status='under_review',updated_at=now() where id=p_pack and status='public';
end $$;

create or replace function public.list_word_pack_moderation()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role','')<>'word_pack_moderator' then raise exception 'MODERATOR_REQUIRED'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.name,'status',p.status,'review_note',p.review_note,
    'entries',(select coalesce(jsonb_agg(jsonb_build_object('word',e.word,'hint',e.hint) order by e.sort_order),'[]'::jsonb)
      from public.word_pack_entries e where e.pack_id=p.id),
    'reports',(select coalesce(jsonb_agg(jsonb_build_object('reason',r.reason,'created_at',r.created_at) order by r.created_at),'[]'::jsonb)
      from public.word_pack_reports r where r.pack_id=p.id)
  ) order by p.created_at),'[]'::jsonb) into result
  from public.word_packs p where p.status in ('pending','under_review');
  return result;
end $$;

create or replace function public.moderate_word_pack(p_pack uuid,p_action text,p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare current_status text; new_status text;
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role','')<>'word_pack_moderator' then raise exception 'MODERATOR_REQUIRED'; end if;
  if p_action not in ('approve','reject','unpublish') then raise exception 'MODERATION_ACTION_INVALID'; end if;
  select status into current_status from public.word_packs where id=p_pack for update;
  if current_status is null then raise exception 'PACK_NOT_FOUND'; end if;
  if p_action='approve' then
    if current_status not in ('pending','under_review') then raise exception 'PACK_NOT_REVIEWABLE'; end if;
    if (select count(*) from public.word_pack_entries where pack_id=p_pack)<10 then raise exception 'PACK_NEEDS_TEN_PAIRS'; end if;
    new_status:='public';
  elsif p_action='reject' then
    if current_status not in ('pending','under_review') then raise exception 'PACK_NOT_REVIEWABLE'; end if;
    new_status:='rejected';
  else
    if current_status not in ('public','under_review') then raise exception 'PACK_NOT_PUBLIC'; end if;
    new_status:='private';
  end if;
  update public.word_packs set status=new_status,
    share_token=case when new_status in ('rejected','private') then null else share_token end,
    review_note=left(coalesce(p_note,''),240),reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now()
    where id=p_pack;
  return new_status;
end $$;

create or replace function public.update_room_settings(p_room uuid,p_mode public.scoring_mode,p_imposters smallint,p_categories text[],p_pack_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare pack_id uuid;
begin
  if p_mode not in ('team','partial','deception') then raise exception 'SCORING_MODE_INVALID'; end if;
  if p_imposters not between 1 and 2 then raise exception 'IMPOSTER_COUNT_INVALID'; end if;
  if coalesce(cardinality(p_categories),0)>6 or p_categories <@ array['Food','Animals','Places','Objects','Nature','Activities']::text[] is not true then raise exception 'CATEGORIES_INVALID'; end if;
  if coalesce(cardinality(p_pack_ids),0)>10 or cardinality(p_categories)+cardinality(p_pack_ids)<1 then raise exception 'WORD_SOURCE_REQUIRED'; end if;
  foreach pack_id in array coalesce(p_pack_ids,'{}'::uuid[]) loop
    if not exists(select 1 from public.word_packs p where p.id=pack_id and (p.owner_id=auth.uid() or p.status='public') and p.status in ('private','public') and (select count(*) from public.word_pack_entries e where e.pack_id=p.id)>=10) then raise exception 'PACK_NOT_SELECTABLE'; end if;
  end loop;
  if p_imposters=2 and (select count(*) from public.room_members where room_id=p_room)<5 then raise exception 'TOO_FEW_PLAYERS_FOR_TWO_IMPOSTERS'; end if;
  update public.rooms set scoring_mode=p_mode,imposter_count=p_imposters,enabled_categories=coalesce(p_categories,'{}'),enabled_pack_ids=coalesce(p_pack_ids,'{}'),updated_at=now() where id=p_room and host_id=auth.uid() and status='lobby';
  if not found then raise exception 'HOST_REQUIRED_OR_ROOM_ACTIVE'; end if;
end $$;

create or replace function public.update_room_settings(p_room uuid,p_mode public.scoring_mode,p_imposters smallint,p_categories text[])
returns void language plpgsql security definer set search_path = '' as $$
declare existing_packs uuid[];
begin
  select enabled_pack_ids into existing_packs from public.rooms where id=p_room;
  perform public.update_room_settings(p_room,p_mode,p_imposters,p_categories,coalesce(existing_packs,'{}'));
end $$;

alter function public.get_room_snapshot(uuid) rename to get_room_snapshot_base;
create or replace function public.get_room_snapshot(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  result:=public.get_room_snapshot_base(p_room);
  return result || jsonb_build_object('enabled_pack_ids',(select enabled_pack_ids from public.rooms where id=p_room),
    'enabled_packs',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) order by p.name),'[]'::jsonb) from public.rooms r cross join unnest(r.enabled_pack_ids) selected(id) join public.word_packs p on p.id=selected.id where r.id=p_room));
end $$;
revoke all on function public.get_room_snapshot_base(uuid) from public,anon,authenticated;

create or replace function public.start_round(p_room uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_room public.rooms; v_match uuid; v_round uuid; v_number int; v_word text; v_hint text;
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
  if v_match is null then insert into public.matches(room_id,scoring_mode,imposter_count,word_categories,word_pack_ids) values(p_room,v_room.scoring_mode,v_room.imposter_count,v_room.enabled_categories,v_room.enabled_pack_ids) returning id into v_match; end if;
  if not exists(select 1 from public.match_word_pool where match_id=v_match) then
    insert into public.match_word_pool(match_id,normalized_word,word,hint)
      select v_match,public.normalize_game_word(w.word),w.word,w.hint from public.word_pairs w where w.category=any((select word_categories from public.matches where id=v_match))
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

revoke all on function public.list_word_packs(text),public.get_word_pack(uuid),public.save_word_pack(uuid,text,jsonb),public.delete_word_pack(uuid),public.submit_word_pack(uuid),public.set_word_pack_share(uuid,boolean),public.get_shared_word_pack(uuid),public.copy_shared_word_pack(uuid),public.report_word_pack(uuid,text),public.list_word_pack_moderation(),public.moderate_word_pack(uuid,text,text),public.update_room_settings(uuid,public.scoring_mode,smallint,text[],uuid[]),public.update_room_settings(uuid,public.scoring_mode,smallint,text[]) from public,anon;
grant execute on function public.list_word_packs(text),public.get_word_pack(uuid),public.save_word_pack(uuid,text,jsonb),public.delete_word_pack(uuid),public.submit_word_pack(uuid),public.set_word_pack_share(uuid,boolean),public.get_shared_word_pack(uuid),public.copy_shared_word_pack(uuid),public.report_word_pack(uuid,text),public.list_word_pack_moderation(),public.moderate_word_pack(uuid,text,text),public.update_room_settings(uuid,public.scoring_mode,smallint,text[],uuid[]),public.update_room_settings(uuid,public.scoring_mode,smallint,text[]) to authenticated;
notify pgrst,'reload schema';
