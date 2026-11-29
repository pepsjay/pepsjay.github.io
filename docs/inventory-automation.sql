alter table public.pj_personal_inventory drop constraint pj_personal_inventory_vial_count_check, add constraint pj_personal_inventory_vial_count_check check(vial_count between 0 and 100000);
alter table public.pj_personal_inventory add column if not exists low_stock integer not null default 1 check(low_stock between 0 and 100000), add column if not exists expires_on date, add column if not exists review_on date, add column if not exists lifecycle text not null default 'Unopened' check(lifecycle in ('Received','Unopened','Opened','In use','Depleted','Discarded')), add column if not exists storage_note text not null default '' check(length(storage_note)<=2000), add column if not exists document_ref text not null default '' check(length(document_ref)<=1000);
create table public.pj_inventory_events(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,peptide_id text not null,created_at timestamptz not null default now(),action text not null,quantity_before integer not null,quantity_after integer not null,cost numeric(12,2) check(cost>=0),notes text not null default '' check(length(notes)<=2000));
alter table public.pj_inventory_events enable row level security;
revoke all on public.pj_inventory_events from public,anon,authenticated;
grant select,insert on public.pj_inventory_events to authenticated;
create policy pj_event_read on public.pj_inventory_events for select to authenticated using(user_id=(select auth.uid()));
create policy pj_event_insert on public.pj_inventory_events for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.pj_personal_inventory p where p.user_id=auth.uid() and p.peptide_id=pj_inventory_events.peptide_id));
create index on public.pj_inventory_events(user_id,created_at desc);
create function public.pj_inventory_update(p_id text,p_expected integer,p_count integer,p_low integer,p_exp date,p_review date,p_state text,p_storage text,p_doc text,p_cost numeric,p_notes text) returns void language plpgsql security invoker set search_path='' as $$ begin
update public.pj_personal_inventory set vial_count=p_count,low_stock=p_low,expires_on=p_exp,review_on=p_review,lifecycle=case when p_count=0 then 'Depleted' else p_state end,storage_note=p_storage,document_ref=p_doc where user_id=auth.uid() and peptide_id=p_id and vial_count=p_expected;
if not found then raise exception 'Inventory changed or unavailable'; end if;
insert into public.pj_inventory_events(peptide_id,action,quantity_before,quantity_after,cost,notes) values(p_id,p_state,p_expected,p_count,p_cost,p_notes);
end $$;
revoke all on function public.pj_inventory_update(text,integer,integer,integer,date,date,text,text,text,numeric,text) from public,anon;
grant execute on function public.pj_inventory_update(text,integer,integer,integer,date,date,text,text,text,numeric,text) to authenticated;