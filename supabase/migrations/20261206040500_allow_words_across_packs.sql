-- A word can appear in different built-in packs, but each pack remains
-- internally unique after normalization.
begin;
drop index if exists public.word_pairs_normalized_word_unique;
create unique index word_pairs_normalized_category_word_unique
  on public.word_pairs(category, public.normalize_game_word(word));
commit;
