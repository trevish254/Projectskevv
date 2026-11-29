-- Published homepage copy and link destinations edited in the visual CMS.
-- Run this once in the Supabase SQL Editor before publishing homepage copy.

create table if not exists public.home_content (
  id text primary key,
  content jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists home_content_set_updated_at on public.home_content;
create trigger home_content_set_updated_at
before update on public.home_content
for each row execute function public.set_updated_at();

alter table public.home_content disable row level security;
grant select, insert, update, delete on table public.home_content to anon, authenticated;
