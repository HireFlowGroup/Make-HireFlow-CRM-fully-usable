-- HireFlow CRM: bruikbare, beveiligde database
create extension if not exists "pgcrypto";

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null,
  city text default '',
  sector text default '',
  contact_name text default '',
  contact_email text default '',
  contact_phone text default '',
  vacancies text default '',
  priority text not null default 'B',
  status text not null default 'Nieuw',
  last_action date,
  follow_up date,
  notes text default '',
  created_at timestamptz default now()
);

-- Bestaande tabel uit eerdere versies veilig aanvullen
alter table public.companies add column if not exists owner_id uuid references auth.users(id) on delete cascade;
alter table public.companies add column if not exists city text default '';
alter table public.companies add column if not exists sector text default '';
alter table public.companies add column if not exists contact_name text default '';
alter table public.companies add column if not exists contact_email text default '';
alter table public.companies add column if not exists contact_phone text default '';
alter table public.companies add column if not exists vacancies text default '';
alter table public.companies add column if not exists priority text default 'B';
alter table public.companies add column if not exists status text default 'Nieuw';
alter table public.companies add column if not exists last_action date;
alter table public.companies add column if not exists follow_up date;
alter table public.companies add column if not exists notes text default '';
alter table public.companies add column if not exists created_at timestamptz default now();

-- Oude user_id-data, indien aanwezig, naar owner_id kopiëren
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='companies' and column_name='user_id'
  ) then
    execute 'update public.companies set owner_id = user_id where owner_id is null';
  end if;
end $$;

alter table public.companies enable row level security;

drop policy if exists "Users manage own companies" on public.companies;
drop policy if exists "Users can view own companies" on public.companies;
drop policy if exists "Users can insert own companies" on public.companies;
drop policy if exists "Users can update own companies" on public.companies;
drop policy if exists "Users can delete own companies" on public.companies;

create policy "Users can view own companies"
on public.companies for select
using (auth.uid() = owner_id);

create policy "Users can insert own companies"
on public.companies for insert
with check (auth.uid() = owner_id);

create policy "Users can update own companies"
on public.companies for update
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

create policy "Users can delete own companies"
on public.companies for delete
using (auth.uid() = owner_id);

create index if not exists companies_owner_status_idx on public.companies(owner_id,status);
create index if not exists companies_follow_up_idx on public.companies(owner_id,follow_up);
