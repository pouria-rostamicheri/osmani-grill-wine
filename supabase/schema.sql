-- Kjør hele filen i Supabase: SQL Editor > New query > Run

create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (phone ~ '^\+[0-9]{8,15}$'),
  guests int not null check (guests between 1 and 12),
  day date not null,
  time time not null,
  note text not null default '' check (char_length(note) <= 300),
  status text not null default 'new' check (status in ('new', 'confirmed', 'done', 'cancelled'))
);
create index reservations_day on public.reservations (day, time);

alter table public.staff enable row level security;
alter table public.reservations enable row level security;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;

-- Gjester kan bare legge inn, aldri lese. Bare ansatte i tabellen «staff» ser navn og numre.
revoke all on public.staff, public.reservations from anon, authenticated;
grant insert (name, phone, guests, day, time, note) on public.reservations to anon, authenticated;
grant select, delete on public.reservations to authenticated;
grant update (status) on public.reservations to authenticated;

create policy "gjest reserverer" on public.reservations for insert to anon, authenticated
  with check (
    status = 'new'
    and day between (now() at time zone 'Europe/Oslo')::date and (now() at time zone 'Europe/Oslo')::date + 90
  );
create policy "ansatte leser" on public.reservations for select to authenticated using (public.is_staff());
create policy "ansatte endrer" on public.reservations for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "ansatte sletter" on public.reservations for delete to authenticated using (public.is_staff());

-- Enkel sperre mot spam
create function public.limit_reservations() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.reservations where phone = new.phone and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.reservations where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too_many';
  end if;
  return new;
end $$;
create trigger limit_reservations before insert on public.reservations
  for each row execute function public.limit_reservations();
