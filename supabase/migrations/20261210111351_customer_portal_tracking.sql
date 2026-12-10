create sequence nexovanta_private.reference_numbers as bigint;
grant usage on sequence nexovanta_private.reference_numbers to authenticated;
create function public.format_reference(prefix text, number bigint) returns text
language sql immutable strict set search_path = ''
as $$ select 'NX-' || prefix || '-' || lpad(number::text, greatest(6, length(number::text)), '0') $$;

alter table public.workspaces
  add column reference_sequence bigint not null default nextval('nexovanta_private.reference_numbers'),
  add column reference_no text generated always as (
    public.format_reference(case kind when 'organization' then 'ORG' else 'IND' end, reference_sequence)
  ) stored unique;

alter table public.work_items
  add column reference_sequence bigint not null default nextval('nexovanta_private.reference_numbers'),
  add column reference_no text generated always as (
    public.format_reference(case kind
      when 'requests' then 'REQ'
      when 'tickets' then 'TKT'
      when 'projects' then 'PRJ'
      when 'milestones' then 'MLS'
      when 'quotations' then 'QUO'
      when 'contracts' then 'CTR'
      when 'payments' then 'PAY'
      when 'procurement' then 'PRC'
      when 'orders' then 'ORD'
      when 'vendors' then 'VND'
      when 'talent' then 'TAL'
      when 'hiring' then 'HIR'
      when 'partners' then 'PRT'
      when 'academy' then 'ACD'
      when 'documents' then 'DOC'
      when 'meetings' then 'MTG'
      when 'sites' then 'LOC'
      when 'reviews' then 'REV'
      when 'assignments' then 'ASN'
      else 'REC' end, reference_sequence)
  ) stored unique;

create table public.customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reference_sequence bigint not null default nextval('nexovanta_private.reference_numbers'),
  reference_no text generated always as (public.format_reference('USR', reference_sequence)) stored unique,
  email text,
  verified_at timestamptz,
  full_name text check (length(trim(full_name)) between 2 and 100),
  account_type text not null default 'individual' check (account_type in ('individual','organization')),
  phone text check (length(phone) between 7 and 32),
  city text check (length(city) between 2 and 100),
  country text check (length(country) between 2 and 100),
  created_at timestamptz not null default now()
);

create function nexovanta_private.sync_customer_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare signup_name text := trim(new.raw_user_meta_data->>'full_name');
begin
  insert into public.customer_profiles (user_id,email,verified_at,full_name,account_type)
  values (new.id,new.email,new.email_confirmed_at,
    case when length(signup_name) between 2 and 100 then signup_name end,
    case when new.raw_user_meta_data->>'account_type' = 'organization' then 'organization' else 'individual' end)
  on conflict(user_id) do update set email=excluded.email, verified_at=excluded.verified_at;
  return new;
end
$$;

insert into public.customer_profiles (user_id,email,verified_at,full_name,account_type,created_at)
select id,email,email_confirmed_at,
  case when length(trim(raw_user_meta_data->>'full_name')) between 2 and 100 then trim(raw_user_meta_data->>'full_name') end,
  case when raw_user_meta_data->>'account_type' = 'organization' then 'organization' else 'individual' end,
  coalesce(created_at,now())
from auth.users where not coalesce(is_anonymous,false)
on conflict(user_id) do nothing;

create trigger nexovanta_sync_customer_profile after insert or update of email,email_confirmed_at on auth.users
for each row when (not coalesce(new.is_anonymous,false)) execute function nexovanta_private.sync_customer_profile();

alter table public.customer_profiles enable row level security;
revoke all on public.customer_profiles from anon, authenticated;
grant select on public.customer_profiles to authenticated;
grant update (full_name,account_type,phone,city,country) on public.customer_profiles to authenticated;
create policy nx_profile_read on public.customer_profiles for select to authenticated
using (user_id = (select auth.uid()) or ((select nexovanta_private.staff()) and verified_at is not null));
create policy nx_profile_update on public.customer_profiles for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke execute on function nexovanta_private.sync_customer_profile() from public, anon, authenticated;

create table public.service_catalog (
  id uuid primary key default gen_random_uuid(),
  reference_sequence bigint not null default nextval('nexovanta_private.reference_numbers'),
  reference_no text generated always as (public.format_reference('SVC', reference_sequence)) stored unique,
  slug text not null unique,
  name text not null,
  description text not null,
  active boolean not null default true,
  display_order smallint not null default 100
);
insert into public.service_catalog(slug,name,description,display_order) values
  ('it-support','IT support','Troubleshoot a device, printer, application or technology issue.',10),
  ('networks','Networks and infrastructure','Set up or improve Wi-Fi, networks, servers and workplace technology.',20),
  ('software','Software and digital','Plan a website, application, integration or automation.',30),
  ('cloud-security','Cloud and cybersecurity','Plan cloud migration, backups, identity or security improvements.',40),
  ('procurement','Technology procurement','Source equipment, installation and ongoing support.',50),
  ('hiring','Technical hiring','Ask Nexovanta to find qualified people or delivery teams.',60),
  ('training','Training and academy','Arrange practical technology training for individuals or teams.',70),
  ('consultation','Consultation and site survey','Discuss the outcome you need or ask for an on-site assessment.',80);
alter table public.service_catalog enable row level security;
revoke all on public.service_catalog from anon, authenticated;
grant select on public.service_catalog to authenticated;
create policy nx_catalog_read on public.service_catalog for select to authenticated
using (active or (select nexovanta_private.staff()));

alter table public.work_items
  add column service_id uuid references public.service_catalog(id),
  add column site_id uuid references public.work_items(id);
create index nx_work_items_service on public.work_items(service_id);
create index nx_work_items_site on public.work_items(site_id);
grant insert (service_id,site_id) on public.work_items to authenticated;
create function nexovanta_private.validate_request_context() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.service_id is not null and not exists (
    select 1 from public.service_catalog s where s.id=new.service_id and s.active
  ) then raise exception 'Select an available service'; end if;
  if new.site_id is not null and not exists (
    select 1 from public.work_items s where s.id=new.site_id and s.workspace_id=new.workspace_id
      and s.kind='sites' and s.status='Active'
  ) then raise exception 'Select an active site in this workspace'; end if;
  return new;
end
$$;
create trigger validate_request_context before insert on public.work_items
for each row execute function nexovanta_private.validate_request_context();
revoke execute on function nexovanta_private.validate_request_context() from public, anon, authenticated;

create function nexovanta_private.add_member_by_reference(target uuid, account_reference text, member_role text) returns void
language plpgsql security definer set search_path = ''
as $$
declare target_user uuid;
begin
  if auth.uid() is null or nexovanta_private.member_role(target) is distinct from 'owner'
    or member_role not in ('manager','member','viewer')
    or not exists (select 1 from public.workspaces where id=target and kind='organization') then
    raise exception 'You do not have permission to add a team member';
  end if;
  select user_id into target_user from public.customer_profiles
    where reference_no=upper(trim(account_reference)) and verified_at is not null;
  if target_user is null then raise exception 'Enter a verified account reference'; end if;
  insert into public.workspace_members (workspace_id,user_id,role) values (target,target_user,member_role);
end
$$;
create function public.add_member_by_reference(target uuid, account_reference text, member_role text) returns void
language sql security invoker set search_path = ''
as $$ select nexovanta_private.add_member_by_reference(target,account_reference,member_role) $$;
revoke execute on function nexovanta_private.add_member_by_reference(uuid,text,text), public.add_member_by_reference(uuid,text,text) from public, anon, authenticated;
grant execute on function nexovanta_private.add_member_by_reference(uuid,text,text), public.add_member_by_reference(uuid,text,text) to authenticated;

alter table public.staff_roles drop constraint staff_roles_role_check;
alter table public.staff_roles add constraint staff_roles_role_check check (role in ('operator','admin','super_admin'));
create function nexovanta_private.super_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.staff_roles where user_id=(select auth.uid()) and role='super_admin') $$;
create or replace function nexovanta_private.admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.staff_roles where user_id=(select auth.uid()) and role in ('admin','super_admin')) $$;
revoke execute on function nexovanta_private.super_admin() from public, anon, authenticated;
grant execute on function nexovanta_private.super_admin() to authenticated;
create policy nx_staff_team_read on public.staff_roles for select to authenticated using ((select nexovanta_private.super_admin()));

create table public.staff_access_events (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  target_reference text not null,
  previous_role text,
  next_role text,
  created_at timestamptz not null default now()
);
alter table public.staff_access_events enable row level security;
revoke all on public.staff_access_events from anon,authenticated;
grant select on public.staff_access_events to authenticated;
create policy nx_staff_events_read on public.staff_access_events for select to authenticated
using ((select nexovanta_private.super_admin()));

create function nexovanta_private.manage_staff(account_reference text, new_role text) returns void
language plpgsql security definer set search_path = ''
as $$
declare target uuid;
declare previous text;
declare ref text := upper(trim(account_reference));
begin
  if not nexovanta_private.super_admin() or new_role not in ('operator','admin','remove') or new_role is null then
    raise exception 'Only the Super Admin can manage staff access';
  end if;
  select user_id into target from public.customer_profiles where reference_no=ref and verified_at is not null;
  if target is null or target=auth.uid() then raise exception 'Select another verified account'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target::text,0));
  select role into previous from public.staff_roles where user_id=target for update;
  if previous='super_admin' then raise exception 'Super Admin access is protected'; end if;
  if new_role='remove' then
    if previous is null then raise exception 'This account has no staff access'; end if;
    delete from public.staff_roles where user_id=target;
  else
    insert into public.staff_roles(user_id,role) values (target,new_role)
    on conflict(user_id) do update set role=excluded.role;
  end if;
  if previous is distinct from nullif(new_role,'remove') then
    insert into public.staff_access_events(actor_id,target_reference,previous_role,next_role)
    values (auth.uid(),ref,previous,nullif(new_role,'remove'));
  end if;
end
$$;
create function public.manage_staff(account_reference text, new_role text) returns void
language sql security invoker set search_path = ''
as $$ select nexovanta_private.manage_staff(account_reference,new_role) $$;
revoke execute on function nexovanta_private.manage_staff(text,text), public.manage_staff(text,text) from public, anon, authenticated;
grant execute on function nexovanta_private.manage_staff(text,text), public.manage_staff(text,text) to authenticated;

alter table public.workspaces
  add column industry text check (length(industry) between 2 and 120),
  add column contact_email text check (length(contact_email) between 3 and 254),
  add column contact_phone text check (length(contact_phone) between 7 and 32),
  add column city text check (length(city) between 2 and 100),
  add column country text check (length(country) between 2 and 100);
grant update (industry,contact_email,contact_phone,city,country) on public.workspaces to authenticated;
create policy nx_org_profile_edit on public.workspaces for update to authenticated
  using (kind='organization' and nexovanta_private.member_role(id)='owner')
  with check (kind='organization' and nexovanta_private.member_role(id)='owner');

create function nexovanta_private.audit_company_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (new.industry,new.contact_email,new.contact_phone,new.city,new.country)
    is distinct from (old.industry,old.contact_email,old.contact_phone,old.city,old.country) then
    insert into public.workspace_events (workspace_id,actor_id,event) values (new.id,auth.uid(),'Organization profile updated');
  end if;
  return new;
end
$$;
create trigger nx_audit_company_profile after update on public.workspaces
for each row execute function nexovanta_private.audit_company_profile();
revoke execute on function nexovanta_private.audit_company_profile() from public,anon,authenticated;
