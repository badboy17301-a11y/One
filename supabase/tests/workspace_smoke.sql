begin;
insert into auth.users(id,email,aud,role) values
('10000000-0000-4000-8000-000000000001','customer-smoke@example.invalid','authenticated','authenticated'),
('10000000-0000-4000-8000-000000000002','other-smoke@example.invalid','authenticated','authenticated'),
('10000000-0000-4000-8000-000000000003','staff-smoke@example.invalid','authenticated','authenticated');
insert into public.staff_roles(user_id, role) values ('10000000-0000-4000-8000-000000000003', 'admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

do $$
declare personal uuid;
declare org uuid;
declare item uuid;
begin
  personal := public.create_workspace('', 'personal');
  if personal is distinct from public.create_workspace('', 'personal') then raise exception 'Personal workspace duplicated'; end if;
  org := public.create_workspace('Smoke organization', 'organization');
  perform set_config('nx.org',org::text,true);
  insert into public.work_items(workspace_id,kind,title,details)
    values (org,'requests','Office network','Managed network assessment') returning id into item;
  perform set_config('nx.request',item::text,true);
  if not exists(select 1 from public.workspace_events where item_id = item and to_status = 'Submitted') then raise exception 'Missing request audit'; end if;
  begin
    insert into public.work_items(workspace_id,kind,title,details) values (org,'vendors','Restricted vendor','Cannot create this');
    raise exception 'Customer created a vendor';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$
begin
  if exists(select 1 from public.work_items where workspace_id = current_setting('nx.org')::uuid) then raise exception 'Tenant isolation failed'; end if;
  if exists(select 1 from public.workspace_events where workspace_id = current_setting('nx.org')::uuid) then raise exception 'Audit isolation failed'; end if;
end $$;

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$
declare org uuid := current_setting('nx.org')::uuid;
declare request uuid := current_setting('nx.request')::uuid;
declare quote uuid;
declare payment uuid;
begin
  update public.work_items set status = 'Assessing' where id = request;
  insert into public.work_notes(item_id,body,internal) values (request,'Staff-only cost discussion',true);
  insert into public.work_items(workspace_id,kind,title,details,parent_id,amount,currency)
    values (org,'quotations','Managed network quote','Installation and ongoing support',request,50000,'PKR') returning id into quote;
  perform set_config('nx.quote',quote::text,true);
  insert into public.work_items(workspace_id,kind,title,details,parent_id,amount,currency)
    values (org,'payments','Project deposit','External transfer instructions',quote,10000,'PKR') returning id into payment;
  perform set_config('nx.payment',payment::text,true);
  insert into public.work_items(workspace_id,kind,title,details) values (org,'vendors','Restricted vendor','Internal supplier account');
  if not exists(select 1 from public.workspace_events where item_id = request and internal) then raise exception 'Internal audit missing'; end if;
end $$;

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare org uuid := current_setting('nx.org')::uuid;
declare payment uuid := current_setting('nx.payment')::uuid;
declare file text := payment::text || '/proof.pdf';
begin
  if exists(select 1 from public.work_items where workspace_id = org and kind in ('vendors','quotations')) then raise exception 'Draft or vendor leaked'; end if;
  if exists(select 1 from public.work_notes where internal) then raise exception 'Internal note leaked'; end if;
  insert into storage.objects(bucket_id,name,owner_id) values('workspace-files',file,auth.uid()::text);
  update public.work_items set status='Proof submitted',proof_path=file where id=payment;
  if not exists(select 1 from public.work_items where id=payment and status='Proof submitted') then raise exception 'Proof did not submit'; end if;
  begin
    update public.work_items set status = 'Verified' where id=payment;
    raise exception 'Customer verified a payment';
  exception when raise_exception then
    if sqlerrm <> 'Invalid payment transition' then raise; end if;
  end;
end $$;

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
update public.work_items set status='Issued' where id=current_setting('nx.quote')::uuid;
update public.work_items set status='Verified' where id=current_setting('nx.payment')::uuid;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
update public.work_items set status='Accepted' where id=current_setting('nx.quote')::uuid;
insert into public.workspace_members(workspace_id,user_id,role)
  values(current_setting('nx.org')::uuid,'10000000-0000-4000-8000-000000000002','viewer');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$
declare org uuid := current_setting('nx.org')::uuid;
begin
  if not exists(select 1 from public.work_items where workspace_id=org and status='Accepted') then raise exception 'Member missing accepted quotation'; end if;
  if not exists(select 1 from public.work_items where workspace_id=org and status='Verified') then raise exception 'Member missing verified payment'; end if;
  begin
    insert into public.work_items(workspace_id,kind,title,details) values (org,'requests','Viewer request','Cannot create this');
    raise exception 'Viewer write was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
select 'workspace, permissions, requests, audit, quotes and payment proof verified' as result;
