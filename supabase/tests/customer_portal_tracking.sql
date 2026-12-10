begin;
insert into auth.users(id,email,email_confirmed_at,aud,role,raw_user_meta_data) values
('75000000-0000-4000-8000-000000000001','portal-owner@example.invalid',now(),'authenticated','authenticated','{"full_name":"Test organization owner","account_type":"organization"}'),
('75000000-0000-4000-8000-000000000002','portal-member@example.invalid',now(),'authenticated','authenticated','{}'),
('75000000-0000-4000-8000-000000000003','portal-founder@example.invalid',now(),'authenticated','authenticated','{}');
insert into public.staff_roles(user_id,role) values('75000000-0000-4000-8000-000000000003','super_admin');
select set_config('nx.member_ref',(select reference_no from public.customer_profiles where user_id='75000000-0000-4000-8000-000000000002'),true);
do $$
begin
  if not exists(select 1 from public.customer_profiles where user_id='75000000-0000-4000-8000-000000000001'
    and full_name='Test organization owner' and account_type='organization' and verified_at is not null)
  then raise exception 'Signup profile was not captured'; end if;
  if exists (
    select reference_sequence from (
      select reference_sequence from public.workspaces union all
      select reference_sequence from public.work_items union all
      select reference_sequence from public.customer_profiles union all
      select reference_sequence from public.service_catalog
    ) refs group by reference_sequence having count(*) > 1
  ) then raise exception 'Global suffix collision'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','75000000-0000-4000-8000-000000000001',true);
do $$
declare org uuid;
declare site uuid;
declare service uuid;
declare other_org uuid;
declare ref text;
begin
  if exists(select 1 from public.customer_profiles where user_id='75000000-0000-4000-8000-000000000002')
    then raise exception 'Account privacy failed'; end if;
  org := public.create_workspace('Reference test organization','organization');
  other_org := public.create_workspace('Second test site owner','organization');
  select id into strict service from public.service_catalog where slug='it-support';
  insert into public.work_items(workspace_id,kind,title,details) values (org,'sites','Main site','Location details') returning id into site;
  update public.workspaces set industry='Manufacturing',city='Peshawar' where id=org;
  if not exists(select 1 from public.workspace_events where workspace_id=org and event='Organization profile updated')
    then raise exception 'Organization profile audit missing'; end if;
  insert into public.work_items(workspace_id,kind,title,details,site_id,service_id)
    values(org,'tickets','Service issue','Test description',site,service) returning reference_no into ref;
  if ref !~ '^NX-TKT-[0-9]{6,}$' then raise exception 'Readable reference missing'; end if;
  begin
    insert into public.work_items(workspace_id,kind,title,details,site_id)
      values(other_org,'tickets','Service issue','Invalid cross-workspace site',site);
    raise exception 'Site access failed';
  exception when raise_exception then
    if sqlerrm <> 'Select an active site in this workspace' then raise; end if;
  end;
  perform public.add_member_by_reference(org,current_setting('nx.member_ref'),'viewer');
  if not exists(select 1 from public.workspace_members where workspace_id=org and user_id='75000000-0000-4000-8000-000000000002' and role='viewer')
    then raise exception 'Reference lookup did not add member'; end if;
  begin
    perform public.manage_staff(current_setting('nx.member_ref'),'admin');
    raise exception 'Customer changed staff access';
  exception when raise_exception then
    if sqlerrm <> 'Only the Super Admin can manage staff access' then raise; end if;
  end;
end $$;
select set_config('request.jwt.claim.sub','75000000-0000-4000-8000-000000000003',true);
do $$
begin
  perform public.manage_staff(current_setting('nx.member_ref'),'operator');
  if not exists(select 1 from public.staff_roles where user_id='75000000-0000-4000-8000-000000000002' and role='operator')
    then raise exception 'Role grant failed'; end if;
  if not exists(select 1 from public.staff_access_events where target_reference=current_setting('nx.member_ref') and next_role='operator')
    then raise exception 'Role grant was not audited'; end if;
  perform public.manage_staff(current_setting('nx.member_ref'),'remove');
  if exists(select 1 from public.staff_roles where user_id='75000000-0000-4000-8000-000000000002')
    then raise exception 'Role removal failed'; end if;
end $$;
rollback;
select 'Verified references, profile privacy, location integrity and founder permissions' as result;
