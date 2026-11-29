create table public.pj_saved_dosing (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 peptide_id text,
 peptide_name text not null check (char_length(trim(peptide_name)) between 1 and 200),
 seller text not null check (char_length(trim(seller)) between 1 and 200),
 parameters jsonb not null check (jsonb_typeof(parameters)='object'),
 created_at timestamptz not null default now()
);
alter table public.pj_saved_dosing enable row level security;
revoke all on public.pj_saved_dosing from anon, authenticated;
grant select, insert, delete on public.pj_saved_dosing to authenticated;
create index pj_saved_dosing_owner_idx on public.pj_saved_dosing(user_id,created_at desc);
create policy dosing_read on public.pj_saved_dosing for select to authenticated using (user_id=(select auth.uid()) and exists(select 1 from public.pj_inventory_members m where m.user_id=(select auth.uid()) and m.verified));
create policy dosing_insert on public.pj_saved_dosing for insert to authenticated with check (user_id=(select auth.uid()) and exists(select 1 from public.pj_inventory_members m where m.user_id=(select auth.uid()) and m.verified) and (peptide_id is null or exists(select 1 from public.pj_personal_inventory i where i.user_id=(select auth.uid()) and i.peptide_id=pj_saved_dosing.peptide_id)));
create policy dosing_delete on public.pj_saved_dosing for delete to authenticated using (user_id=(select auth.uid()) and exists(select 1 from public.pj_inventory_members m where m.user_id=(select auth.uid()) and m.verified));