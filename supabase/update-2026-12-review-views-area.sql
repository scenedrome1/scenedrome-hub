-- Adds the area (region / governorate) next to city + country on Review analytics views.
alter table public.review_views add column if not exists area text;
notify pgrst, 'reload schema';
