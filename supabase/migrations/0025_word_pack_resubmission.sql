-- Edits to a reviewed pack already move it to pending, so submission remains idempotent.
create or replace function public.submit_word_pack(p_pack uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare pack_row public.word_packs;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'ACCOUNT_REQUIRED'; end if;
  select * into pack_row from public.word_packs where id=p_pack and owner_id=auth.uid() for update;
  if pack_row.id is null then raise exception 'PACK_NOT_FOUND'; end if;
  if pack_row.status='public' then return 'public'; end if;
  if pack_row.status='pending' then return 'pending'; end if;
  if pack_row.status not in ('private','rejected') then raise exception 'PACK_REVIEW_IN_PROGRESS'; end if;
  if (select count(*) from public.word_pack_entries where pack_id=p_pack)<10 then raise exception 'PACK_NEEDS_TEN_PAIRS'; end if;
  update public.word_packs set status='pending',review_note=null,updated_at=now() where id=p_pack;
  return 'pending';
end $$;
revoke all on function public.submit_word_pack(uuid) from public,anon;
grant execute on function public.submit_word_pack(uuid) to authenticated;
