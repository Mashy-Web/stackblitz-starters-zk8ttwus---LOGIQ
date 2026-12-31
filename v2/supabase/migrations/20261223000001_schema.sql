-- Curriculum (read-only to the app; changed through migrations)
create table public.subjects (
  id text primary key,
  name text not null unique,
  position int not null
);

create table public.specifications (
  id text primary key,
  subject_id text not null references public.subjects,
  board text not null,
  name text not null,
  position int not null,
  unique (subject_id, name),
  unique (id, subject_id)
);

create table public.topics (
  id text primary key,
  specification_id text not null references public.specifications,
  name text not null,
  position int not null,
  unique (specification_id, name)
);

-- Student data
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null check (char_length(username) between 1 and 50),
  retention_drop_days int not null default 3 check (retention_drop_days between 1 and 14),
  timezone text not null default 'Europe/London' check (char_length(timezone) between 1 and 64)
);

create table public.user_subjects (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  subject_id text not null,
  specification_id text not null,
  primary key (user_id, subject_id),
  -- The specification must belong to the subject.
  foreign key (specification_id, subject_id) references public.specifications (id, subject_id)
);

-- Kept when a subject is removed, so adding it back restores progress.
create table public.topic_ratings (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  topic_id text not null references public.topics,
  confidence int not null check (confidence between 1 and 5),
  rated_at timestamptz not null default now(),
  version int not null default 1,
  primary key (user_id, topic_id)
);

-- The client generates the ID so a retried save is not counted twice.
create table public.study_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  topic_id text not null references public.topics,
  minutes int not null check (minutes between 1 and 120),
  completed_at timestamptz not null default now()
);
create index on public.study_sessions (user_id, completed_at);

-- To avoid overwriting a newer rating from another device, clients update with
-- "where version = <the version they read>" and treat 0 rows as a conflict.
create function public.touch_rating() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  new.rated_at := now();
  return new;
end $$;

create trigger touch_rating before update on public.topic_ratings
for each row execute function public.touch_rating();

-- Every account gets a profile, including accounts that already exist.
create function public.default_username(metadata jsonb, email text) returns text
language sql immutable set search_path = '' as $$
  select left(coalesce(
    nullif(trim(metadata ->> 'username'), ''),
    nullif(split_part(email, '@', 1), ''),
    'Student'
  ), 50)
$$;

create function public.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username)
  values (new.id, public.default_username(new.raw_user_meta_data, new.email));
  return new;
end $$;

create trigger create_profile after insert on auth.users
for each row execute function public.create_profile();

insert into public.profiles (id, username)
select id, public.default_username(raw_user_meta_data, email) from auth.users;

revoke execute on function public.touch_rating(), public.create_profile(),
  public.default_username(jsonb, text) from public, anon, authenticated;

-- Access: start from nothing, then grant only what the app needs.
revoke all on public.subjects, public.specifications, public.topics, public.profiles,
  public.user_subjects, public.topic_ratings, public.study_sessions from anon, authenticated;

grant select on public.subjects, public.specifications, public.topics to anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, retention_drop_days, timezone) on public.profiles to authenticated;
grant select, insert, update, delete on public.user_subjects to authenticated;
grant select, insert, update on public.topic_ratings to authenticated;
grant select, insert on public.study_sessions to authenticated;

alter table public.subjects enable row level security;
alter table public.specifications enable row level security;
alter table public.topics enable row level security;
alter table public.profiles enable row level security;
alter table public.user_subjects enable row level security;
alter table public.topic_ratings enable row level security;
alter table public.study_sessions enable row level security;

create policy "Anyone can read" on public.subjects for select using (true);
create policy "Anyone can read" on public.specifications for select using (true);
create policy "Anyone can read" on public.topics for select using (true);

create policy "Own rows only" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Own rows only" on public.user_subjects for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own rows only" on public.topic_ratings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own rows only" on public.study_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
