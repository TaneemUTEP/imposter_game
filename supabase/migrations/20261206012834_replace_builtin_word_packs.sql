-- Replace the built-in word library with age-flexible packs inspired by the
-- user's linked guide. Existing match_word_pool rows remain frozen for history.
begin;

alter table public.rooms drop constraint rooms_word_sources_check;
alter table public.matches drop constraint matches_word_sources_check;
alter table public.word_pairs drop constraint word_pair_category_check;

-- Convert existing room choices to one equivalent built-in pack. Existing
-- match snapshots keep their original labels so completed-game history is intact.
update public.rooms
set enabled_categories = case
  when coalesce(cardinality(enabled_categories), 0) = 0 then '{}'::text[]
  else array[
    case enabled_categories[1]
      when 'Food' then 'Food & Drink'
      when 'Animals' then 'Kids'
      when 'Places' then 'Places & Travel'
      when 'Objects' then 'Easy'
      when 'Nature' then 'Hard'
      when 'Activities' then 'Pop Culture'
      else enabled_categories[1]
    end
  ]::text[]
end;

alter table public.rooms add constraint rooms_word_sources_check check (
  cardinality(enabled_categories) between 0 and 1
  and enabled_categories <@ array['Easy','Food & Drink','Places & Travel','Pop Culture','Hard','Christmas & Winter','Kids']::text[]
  and cardinality(enabled_pack_ids) <= 10
  and cardinality(enabled_categories) + cardinality(enabled_pack_ids) >= 1
);

-- Historical match snapshots may still carry the retired built-in names.
alter table public.matches add constraint matches_word_sources_check check (
  cardinality(word_categories) between 0 and 6
  and word_categories <@ array[
    'Easy','Food & Drink','Places & Travel','Pop Culture','Hard','Christmas & Winter','Kids',
    'Food','Animals','Places','Objects','Nature','Activities'
  ]::text[]
  and cardinality(word_pack_ids) <= 10
  and cardinality(word_categories) + cardinality(word_pack_ids) >= 1
);

delete from public.word_pairs;

insert into public.word_pairs(category, word, hint) values
-- Easy / beginner-friendly
('Easy','Dog','Leash'),
('Easy','Birthday','Candles'),
('Easy','Snowman','Carrot'),
('Easy','School','Bell'),
('Easy','Airport','Gate'),
('Easy','Hospital','Waiting'),
('Easy','Banana','Peel'),
('Easy','Rainbow','Colors'),
('Easy','Football','Whistle'),
('Easy','Dentist','Chair'),
('Easy','Cinema','Popcorn'),
('Easy','Camping','Tent'),
('Easy','Ice cream','Cone'),
('Easy','Library','Quiet'),
('Easy','Zoo','Cage'),
('Easy','Supermarket','Trolley'),
('Easy','Train','Tracks'),
('Easy','Pirate','Treasure'),
('Easy','Fire truck','Hose'),
('Easy','Balloon','Party'),
('Easy','Bicycle','Pedal'),
('Easy','Rocket','Launch'),

-- Food & drink
('Food & Drink','Sushi','Wasabi'),
('Food & Drink','Tacos','Shell'),
('Food & Drink','Pancakes','Syrup'),
('Food & Drink','Burger','Bun'),
('Food & Drink','Coffee','Bean'),
('Food & Drink','Champagne','Toast'),
('Food & Drink','Popcorn','Butter'),
('Food & Drink','Chocolate','Melt'),
('Food & Drink','Avocado','Brunch'),
('Food & Drink','Spaghetti','Sunday'),
('Food & Drink','Barbecue','Charcoal'),
('Food & Drink','Smoothie','Blender'),
('Food & Drink','Croissant','Paris'),
('Food & Drink','Hot dog','Mustard'),
('Food & Drink','Dumpling','Basket'),
('Food & Drink','Mango','Island'),
('Food & Drink','Pretzel','Twist'),
('Food & Drink','Lasagna','Oven'),
('Food & Drink','Waffle','Grid'),
('Food & Drink','Blueberry','Purple'),
('Food & Drink','Burrito','Salsa'),
('Food & Drink','Lemonade','Pitcher'),

-- Places & travel
('Places & Travel','Beach','Sand'),
('Places & Travel','Las Vegas','Neon'),
('Places & Travel','Paris','Tower'),
('Places & Travel','Cruise','Deck'),
('Places & Travel','Road trip','Snacks'),
('Places & Travel','Hotel','Key'),
('Places & Travel','Gym','Mirror'),
('Places & Travel','Desert','Camel'),
('Places & Travel','Ski resort','Lift'),
('Places & Travel','Escape room','Timer'),
('Places & Travel','Haunted house','Creak'),
('Places & Travel','Wedding','Aisle'),
('Places & Travel','Festival','Wristband'),
('Places & Travel','Train station','Platform'),
('Places & Travel','Harbor','Tide'),
('Places & Travel','Waterfall','Rapids'),
('Places & Travel','Canyon','Echo'),
('Places & Travel','Island','Ferry'),
('Places & Travel','National park','Ranger'),
('Places & Travel','Amusement park','Carousel'),
('Places & Travel','Stadium','Cheers'),
('Places & Travel','Vineyard','Harvest'),

-- Pop culture
('Pop Culture','Netflix','Chill'),
('Pop Culture','TikTok','Clock'),
('Pop Culture','Taylor Swift','Bracelet'),
('Pop Culture','Spotify','Wrapped'),
('Pop Culture','Instagram','Grid'),
('Pop Culture','Selfie','Angle'),
('Pop Culture','Harry Potter','Scar'),
('Pop Culture','Barbie','Pink'),
('Pop Culture','Super Bowl','Commercial'),
('Pop Culture','Meme','Caption'),
('Pop Culture','iPhone','Notch'),
('Pop Culture','Tinder','Flame'),
('Pop Culture','Disney','Castle'),
('Pop Culture','Minecraft','Pickaxe'),
('Pop Culture','YouTube','Creator'),
('Pop Culture','Pokemon','Eevee'),
('Pop Culture','Mario','Mushroom'),
('Pop Culture','Beyonce','Tour'),
('Pop Culture','Star Wars','Lightsaber'),
('Pop Culture','Stranger Things','UpsideDown'),
('Pop Culture','Lego','Brick'),
('Pop Culture','Marvel','Avengers'),

-- Hard / experienced groups
('Hard','Deja vu','Again'),
('Hard','Bitcoin','Mine'),
('Hard','Hangover','Morning'),
('Hard','Photobomb','Background'),
('Hard','Procrastination','Later'),
('Hard','Jet lag','Tired'),
('Hard','Nostalgia','Past'),
('Hard','Karma','Return'),
('Hard','Gossip','Whisper'),
('Hard','Inflation','Prices'),
('Hard','Sunburn','Aloe'),
('Hard','Skydiving','Freefall'),
('Hard','Eclipse','Shadow'),
('Hard','Labyrinth','Minotaur'),
('Hard','Paradox','Loop'),
('Hard','Mirage','Horizon'),
('Hard','Black hole','Singularity'),
('Hard','Hypnosis','Pendulum'),
('Hard','Quicksand','Sinking'),
('Hard','Quantum','Particle'),
('Hard','Anonymity','Mask'),
('Hard','Permafrost','Tundra'),

-- Christmas & winter
('Christmas & Winter','Santa','Chimney'),
('Christmas & Winter','Mistletoe','Kiss'),
('Christmas & Winter','Gingerbread','Dough'),
('Christmas & Winter','Advent calendar','Door'),
('Christmas & Winter','Reindeer','Antler'),
('Christmas & Winter','Ugly sweater','Knit'),
('Christmas & Winter','Snowball','Throw'),
('Christmas & Winter','Eggnog','Cinnamon'),
('Christmas & Winter','Christmas tree','Lights'),
('Christmas & Winter','Secret Santa','Gift'),
('Christmas & Winter','Blizzard','Sledding'),
('Christmas & Winter','Fireplace','Stocking'),
('Christmas & Winter','Frostbite','Gloves'),
('Christmas & Winter','Icicle','Gutter'),
('Christmas & Winter','Sleigh','Runners'),
('Christmas & Winter','Ornament','Glitter'),
('Christmas & Winter','Caroling','Choir'),
('Christmas & Winter','North Pole','Compass'),
('Christmas & Winter','Snowflake','Microscope'),
('Christmas & Winter','Hot cocoa','Marshmallow'),
('Christmas & Winter','Nutcracker','Ballet'),
('Christmas & Winter','Hanukkah','Menorah'),
('Christmas & Winter','Kwanzaa','Kinara'),

-- Kids / family-friendly
('Kids','Puppy','Bark'),
('Kids','School bus','Yellow'),
('Kids','Swimming pool','Splash'),
('Kids','Crayon','Eraser'),
('Kids','Trampoline','Bounce'),
('Kids','Kite','Wind'),
('Kids','Scooter','Helmet'),
('Kids','Puppet','Stage'),
('Kids','Bubble','Soap'),
('Kids','Pajamas','Bedtime'),
('Kids','Sticker','Notebook'),
('Kids','Toy robot','Battery'),
('Kids','Sandbox','Bucket'),
('Kids','Lunchbox','Recess'),
('Kids','Sleepover','Pillow'),
('Kids','Tooth fairy','Pillowcase'),
('Kids','Water slide','Summer'),
('Kids','Pinata','Confetti'),
('Kids','Storybook','Bedtime'),
('Kids','Teddy bear','Cuddle'),
('Kids','Playground','Swing'),
('Kids','Dinosaur','Roar');

alter table public.word_pairs add constraint word_pair_category_check check (
  category in ('Easy','Food & Drink','Places & Travel','Pop Culture','Hard','Christmas & Winter','Kids')
);
alter table public.word_pairs add constraint word_pair_hint_single_word_check check (hint ~ '^[[:alpha:]]+$');
alter table public.rooms alter column enabled_categories set default array['Easy']::text[];

-- Keep old web clients functional during rollout: map their category names to
-- a single equivalent pack, while new clients can only select one built-in pack.
create or replace function public.update_room_settings(
  p_room uuid, p_mode public.scoring_mode, p_imposters smallint,
  p_categories text[], p_pack_ids uuid[]
) returns void language plpgsql security definer set search_path = '' as $$
declare
  requested_categories text[] := coalesce(p_categories, '{}'::text[]);
  selected_categories text[];
  selected_category text;
  legacy_categories constant text[] := array['Food','Animals','Places','Objects','Nature','Activities']::text[];
  current_categories constant text[] := array['Easy','Food & Drink','Places & Travel','Pop Culture','Hard','Christmas & Winter','Kids']::text[];
  pack_id uuid;
begin
  if p_mode not in ('team','partial','deception') then raise exception 'SCORING_MODE_INVALID'; end if;
  if p_imposters not between 1 and 2 then raise exception 'IMPOSTER_COUNT_INVALID'; end if;
  if requested_categories <@ (current_categories || legacy_categories) is not true then raise exception 'CATEGORIES_INVALID'; end if;
  if cardinality(requested_categories) > 1 then
    if not (requested_categories && legacy_categories) then raise exception 'CATEGORIES_INVALID'; end if;
    selected_category := requested_categories[1];
  elsif cardinality(requested_categories) = 1 then
    selected_category := requested_categories[1];
  end if;
  selected_category := case selected_category
    when 'Food' then 'Food & Drink'
    when 'Animals' then 'Kids'
    when 'Places' then 'Places & Travel'
    when 'Objects' then 'Easy'
    when 'Nature' then 'Hard'
    when 'Activities' then 'Pop Culture'
    else selected_category
  end;
  selected_categories := case when selected_category is null then '{}'::text[] else array[selected_category] end;
  if selected_categories <@ current_categories is not true then raise exception 'CATEGORIES_INVALID'; end if;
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
