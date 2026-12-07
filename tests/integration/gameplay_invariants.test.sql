-- pgTAP schema/seed invariants. Run only against an isolated local/staging DB.
begin;
select plan(14);

select has_table('public','room_waitlist','active-round arrivals have a waitlist');
select has_column('public','room_waitlist','ready','queued players can ready for promotion');
select has_column('public','matches','word_categories','match categories are frozen');
select has_column('public','round_roles','seat','round seating is snapshotted');
select ok((
  select qual not in ('true','(true)')
  from pg_policies
  where schemaname='public' and tablename='profiles' and policyname='profile read self or room peer'
),'profile reads are restricted to self or room peers');
select is((select count(*)::integer from public.word_pairs),700,'exactly 700 built-in word pairs are seeded');
select is((select count(distinct category)::integer from public.word_pairs),6,'all six built-in packs are represented');
select is((select count(*)::integer from public.word_pairs where category='Object'),200,'Object contains exactly 200 words');
select is((select count(*)::integer from (select category from public.word_pairs where category<>'Object' group by category having count(*) <> 100) packs),0,'the other built-in packs contain exactly 100 words');
select ok(not exists(select 1 from public.word_pairs where category not in ('Object','Food','Place','Pop Culture','Christmas','Kids')),'only the current built-in pack names are seeded');
select ok((select pg_get_constraintdef(oid) like '%cardinality(enabled_categories) <= 1%'
  from pg_constraint where conrelid='public.rooms'::regclass and conname='rooms_word_sources_check'),
  'a room can use only one built-in pack');
select is((select count(*)::integer from (select category,public.normalize_game_word(word) from public.word_pairs group by category,public.normalize_game_word(word) having count(*)>1) duplicates),0,
          'normalized secret words are unique within each pack');
select is((select count(*)::integer from public.word_pairs where position(public.normalize_game_word(word) in public.normalize_game_word(hint))>0),0,
          'hints do not contain their answer');
select is((select count(*)::integer from public.word_pairs where hint !~ '^[[:alpha:]]+$'),0,
          'every built-in hint is exactly one word');
select is((select count(*)::integer from public.word_pairs where public.normalize_game_word(word)=any(array[
  'groupchat','autocorrect','situationship','snoozebutton','selfcheckout','replyall',
  'karaoke','weddingspeech','ghosting','ikea','termsandconditions','hotsauce'
]::text[])),0,'adult-only funny-word examples are not seeded');

select * from finish();
rollback;
