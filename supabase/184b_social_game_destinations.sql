begin;
alter table public.social_post_links drop constraint social_post_links_demo_check;
alter table public.social_post_links add constraint social_post_links_demo_check check (
  demo in ('home','wheel','matchup','quiz','/games/icecream','/games/doctor','/games/airport','/games/restaurant','/games/shopping')
);
commit;
