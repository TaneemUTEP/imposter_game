-- Consolidate the built-in library into the six requested game-night packs.
-- Completed matches keep their original category snapshots and word pools.
begin;

alter table public.rooms drop constraint rooms_word_sources_check;
alter table public.matches drop constraint matches_word_sources_check;
alter table public.word_pairs drop constraint word_pair_category_check;

-- Retire the mixed Easy/Hard lists and replace them with an Object pack.
delete from public.word_pairs where category in ('Easy', 'Hard');

update public.word_pairs
set category = case category
  when 'Food & Drink' then 'Food'
  when 'Places & Travel' then 'Place'
  when 'Christmas & Winter' then 'Christmas'
  else category
end;

-- Move active lobby selections to the new labels. Keep matches.word_categories
-- untouched because those are historical snapshots.
update public.rooms
set enabled_categories = case
  when coalesce(cardinality(enabled_categories), 0) = 0 then '{}'::text[]
  else array[
    case enabled_categories[1]
      when 'Easy' then 'Object'
      when 'Hard' then 'Object'
      when 'Objects' then 'Object'
      when 'Food & Drink' then 'Food'
      when 'Places & Travel' then 'Place'
      when 'Places' then 'Place'
      when 'Christmas & Winter' then 'Christmas'
      when 'Activities' then 'Pop Culture'
      when 'Nature' then 'Place'
      when 'Animals' then 'Kids'
      else enabled_categories[1]
    end
  ]::text[]
end;

alter table public.rooms add constraint rooms_word_sources_check check (
  cardinality(enabled_categories) between 0 and 1
  and enabled_categories <@ array['Object','Food','Place','Pop Culture','Christmas','Kids']::text[]
  and cardinality(enabled_pack_ids) <= 10
  and cardinality(enabled_categories) + cardinality(enabled_pack_ids) >= 1
);

-- Permit both the current labels and retired labels in frozen match snapshots.
alter table public.matches add constraint matches_word_sources_check check (
  cardinality(word_categories) between 0 and 6
  and word_categories <@ array[
    'Object','Food','Place','Pop Culture','Christmas','Kids',
    'Easy','Food & Drink','Places & Travel','Hard','Christmas & Winter',
    'Animals','Places','Objects','Nature','Activities'
  ]::text[]
  and cardinality(word_pack_ids) <= 10
  and cardinality(word_categories) + cardinality(word_pack_ids) >= 1
);

alter table public.rooms alter column enabled_categories set default array['Object']::text[];

insert into public.word_pairs(category, word, hint) values
('Object','Duffle bag','Zipper'),
('Object','Umbrella','Rain'),
('Object','Flashlight','Beam'),
('Object','Toothbrush','Enamel'),
('Object','Pliers','Toolbox'),
('Object','Hammer','Nail'),
('Object','Screwdriver','Toolkit'),
('Object','Wrench','Plumber'),
('Object','Ladder','Height'),
('Object','Mirror','Reflection'),
('Object','Candle','Flame'),
('Object','Lantern','Campsite'),
('Object','Kettle','Steam'),
('Object','Toaster','Breakfast'),
('Object','Blender','Smoothie'),
('Object','Microwave','Leftovers'),
('Object','Refrigerator','Magnet'),
('Object','Freezer','Frost'),
('Object','Oven','Baking'),
('Object','Frying pan','Stove'),
('Object','Saucepan','Pasta'),
('Object','Plate','Dinner'),
('Object','Bowl','Cereal'),
('Object','Mug','Coffee'),
('Object','Glass','Water'),
('Object','Fork','Dining'),
('Object','Spoon','Soup'),
('Object','Knife','Chef'),
('Object','Chopsticks','Sushi'),
('Object','Cutting board','Vegetables'),
('Object','Sponge','Dishes'),
('Object','Towel','Cotton'),
('Object','Blanket','Warmth'),
('Object','Pillow','Sleep'),
('Object','Mattress','Bedroom'),
('Object','Chair','Sitting'),
('Object','Table','Furniture'),
('Object','Desk','Homework'),
('Object','Lamp','Reading'),
('Object','Clock','Ticking'),
('Object','Wristwatch','Wrist'),
('Object','Notebook','Pages'),
('Object','Fountain pen','Ink'),
('Object','Pencil','Graphite'),
('Object','Chalk','Blackboard'),
('Object','Ruler','Inches'),
('Object','Stapler','Office'),
('Object','Glue','Craft'),
('Object','Paintbrush','Canvas'),
('Object','Camera','Lens'),
('Object','Tripod','Photography'),
('Object','Binoculars','Wildlife'),
('Object','Telescope','Stars'),
('Object','Compass','Direction'),
('Object','Suitcase','Vacation'),
('Object','Wallet','Cash'),
('Object','Key','Lock'),
('Object','Padlock','Security'),
('Object','Door','Handle'),
('Object','Window','Curtains'),
('Object','Curtain','Fabric'),
('Object','Rug','Floor'),
('Object','Vase','Flowers'),
('Object','Flowerpot','Soil'),
('Object','Basket','Laundry'),
('Object','Bucket','Mop'),
('Object','Mop','Cleaning'),
('Object','Broom','Sweeping'),
('Object','Vacuum','Carpet'),
('Object','Clothes iron','Wrinkle'),
('Object','Coat hanger','Closet'),
('Object','Sewing machine','Fabric'),
('Object','Needle','Thread'),
('Object','Thimble','Sewing'),
('Object','Guitar','Strings'),
('Object','Piano','Concert'),
('Object','Drum','Rhythm'),
('Object','Trumpet','Jazz'),
('Object','Flute','Melody'),
('Object','Headphones','Music'),
('Object','Speaker','Volume'),
('Object','Microphone','Karaoke'),
('Object','Remote control','Television'),
('Object','Television','Screen'),
('Object','Laptop','Keyboard'),
('Object','Tablet','Touchscreen'),
('Object','Mobile phone','Message'),
('Object','Charger','Outlet'),
('Object','Battery','Power'),
('Object','Cable','Connection'),
('Object','Router','Internet'),
('Object','Printer','Ink'),
('Object','Scanner','Documents'),
('Object','Game controller','Console'),
('Object','Dice','Chance'),
('Object','Chessboard','Strategy'),
('Object','Spinning top','String'),
('Object','Boomerang','Australia'),
('Object','Thermos','Insulation'),
('Object','Hardhat','Construction');

alter table public.word_pairs add constraint word_pair_category_check check (
  category in ('Object','Food','Place','Pop Culture','Christmas','Kids')
);
-- Translate category values sent by an older web client during a staggered
-- deployment, while persisting only one of the new six labels.
create or replace function public.update_room_settings(
  p_room uuid, p_mode public.scoring_mode, p_imposters smallint,
  p_categories text[], p_pack_ids uuid[]
) returns void language plpgsql security definer set search_path = '' as $$
declare
  requested_category text;
  selected_category text;
  selected_categories text[];
  pack_id uuid;
begin
  if p_mode not in ('team','partial','deception') then raise exception 'SCORING_MODE_INVALID'; end if;
  if p_imposters not between 1 and 2 then raise exception 'IMPOSTER_COUNT_INVALID'; end if;
  if coalesce(cardinality(p_categories),0)>1 then raise exception 'CATEGORIES_INVALID'; end if;
  requested_category := p_categories[1];
  selected_category := case requested_category
    when 'Easy' then 'Object'
    when 'Hard' then 'Object'
    when 'Objects' then 'Object'
    when 'Food & Drink' then 'Food'
    when 'Places & Travel' then 'Place'
    when 'Places' then 'Place'
    when 'Christmas & Winter' then 'Christmas'
    when 'Activities' then 'Pop Culture'
    when 'Nature' then 'Place'
    when 'Animals' then 'Kids'
    else requested_category
  end;
  if selected_category is not null and selected_category not in ('Object','Food','Place','Pop Culture','Christmas','Kids') then raise exception 'CATEGORIES_INVALID'; end if;
  selected_categories := case when selected_category is null then '{}'::text[] else array[selected_category] end;
  if coalesce(cardinality(p_pack_ids),0)>10 or cardinality(selected_categories)+cardinality(coalesce(p_pack_ids,'{}'::uuid[]))<1 then raise exception 'WORD_SOURCE_REQUIRED'; end if;
  foreach pack_id in array coalesce(p_pack_ids,'{}'::uuid[]) loop
    if not exists(select 1 from public.word_packs p where p.id=pack_id and (p.owner_id=auth.uid() or p.status='public') and p.status in ('private','public') and (select count(*) from public.word_pack_entries e where e.pack_id=p.id)>=10) then raise exception 'PACK_NOT_SELECTABLE'; end if;
  end loop;
  if p_imposters=2 and (select count(*) from public.room_members where room_id=p_room)<5 then raise exception 'TOO_FEW_PLAYERS_FOR_TWO_IMPOSTERS'; end if;
  update public.rooms set scoring_mode=p_mode,imposter_count=p_imposters,enabled_categories=selected_categories,enabled_pack_ids=coalesce(p_pack_ids,'{}'::uuid[]),updated_at=now() where id=p_room and host_id=auth.uid() and status='lobby';
  if not found then raise exception 'HOST_REQUIRED_OR_ROOM_ACTIVE'; end if;
end $$;

notify pgrst, 'reload schema';
commit;
