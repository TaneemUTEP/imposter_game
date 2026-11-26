-- Word-pack schema and client data-boundary invariants. Run on local/staging only.
begin;
select plan(13);

select has_table('public','word_packs','pack metadata has a dedicated table');
select has_table('public','word_pack_entries','word/hint pairs are stored separately');
select has_table('public','match_word_pool','matches snapshot their private word pool');
select has_column('public','rooms','enabled_pack_ids','rooms persist selected packs');
select has_column('public','matches','word_pack_ids','matches freeze selected packs');
select has_trigger('public','matches','validate_match_word_packs_before_write','a pack must still be selectable when match begins');
select ok((select relrowsecurity from pg_class where oid='public.word_pack_entries'::regclass),'word entries have row-level security enabled');
select ok(not has_table_privilege('authenticated','public.word_pack_entries','SELECT'),'clients cannot read raw pack entries');
select ok(not has_table_privilege('authenticated','public.match_word_pool','SELECT'),'clients cannot read frozen match word pools');
select ok(not has_table_privilege('anon','public.word_packs','SELECT'),'anonymous database role cannot enumerate packs directly');
select has_function('public','save_word_pack',array['uuid','text','jsonb'],'pack editing uses a permission-checked RPC');
select has_function('public','moderate_word_pack',array['uuid','text','text'],'moderation uses a permission-checked RPC');
select ok(position('word_pack_entries' in pg_get_functiondef('public.get_room_snapshot(uuid)'::regprocedure))=0,'room snapshots never include pack entries');

select * from finish();
rollback;
