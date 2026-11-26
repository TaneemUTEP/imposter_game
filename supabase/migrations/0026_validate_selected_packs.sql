-- A pack can be edited, reported, or deleted after room settings were saved.
-- Recheck availability as the match is created; established matches keep their frozen pool.
create or replace function public.validate_match_word_packs()
returns trigger language plpgsql security definer set search_path = '' as $$
declare pack_id uuid;
begin
  foreach pack_id in array coalesce(new.word_pack_ids,'{}'::uuid[]) loop
    if not exists(
      select 1 from public.word_packs p
      where p.id=pack_id and p.status in ('private','public')
        and (select count(*) from public.word_pack_entries e where e.pack_id=p.id)>=10
    ) then raise exception 'PACK_NOT_SELECTABLE'; end if;
  end loop;
  return new;
end $$;
revoke all on function public.validate_match_word_packs() from public,anon,authenticated;

create trigger validate_match_word_packs_before_write
before insert or update of word_pack_ids on public.matches
for each row execute function public.validate_match_word_packs();
