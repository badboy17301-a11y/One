create schema nexovanta_private;
revoke all on schema nexovanta_private from public, anon, authenticated;
grant usage on schema nexovanta_private to authenticated;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  kind text not null check (kind in ('personal', 'organization')),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index one_personal_workspace on public.workspaces (created_by) where kind = 'personal';

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_by_user on public.workspace_members (user_id, workspace_id);

create table public.staff_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('operator', 'admin'))
);

create table public.workflow_types (
  kind text primary key,
  internal boolean not null,
  customer_create boolean not null,
  states text[] not null,
  customer_transitions jsonb not null
);
insert into public.workflow_types values
  ('requests', false, true, array['Submitted', 'Assessing', 'Scoped', 'In progress', 'Completed', 'Cancelled'], '[]'),
  ('tickets', false, true, array['Open', 'Acknowledged', 'Investigating', 'Waiting on customer', 'Resolved', 'Closed'], '[]'),
  ('projects', false, false, array['Planned', 'Active', 'On hold', 'Ready for acceptance', 'Completed', 'Cancelled'], '[["Ready for acceptance","Completed"],["Ready for acceptance","Active"]]'),
  ('milestones', false, false, array['Planned', 'In progress', 'Ready for review', 'Accepted', 'Changes requested'], '[["Ready for review","Accepted"],["Ready for review","Changes requested"]]'),
  ('quotations', false, false, array['Draft', 'Issued', 'Accepted', 'Changes requested', 'Declined', 'Expired'], '[["Issued","Accepted"],["Issued","Changes requested"],["Issued","Declined"]]'),
  ('contracts', false, false, array['Draft', 'Sent for review', 'Under review', 'Signed', 'Active', 'Ended'], '[["Sent for review","Under review"]]'),
  ('payments', false, false, array['Awaiting payment', 'Proof submitted', 'Verified', 'Correction required', 'Cancelled'], '[]'),
  ('procurement', false, true, array['Requested', 'Sourcing', 'Quoted', 'Ordered', 'Delivered', 'Cancelled'], '[]'),
  ('orders', true, false, array['Draft', 'Ordered', 'In transit', 'Received', 'Cancelled'], '[]'),
  ('vendors', true, false, array['Under review', 'Approved', 'Suspended', 'Archived'], '[]'),
  ('talent', true, false, array['Applied', 'Screening', 'Verified', 'Placed', 'Archived'], '[]'),
  ('hiring', false, true, array['Submitted', 'Scoping', 'Shortlisting', 'Interviewing', 'Filled', 'Closed'], '[]'),
  ('partners', true, false, array['Under review', 'Verified', 'Active', 'Suspended', 'Archived'], '[]'),
  ('academy', false, true, array['Requested', 'Scheduled', 'Enrolled', 'In progress', 'Completed', 'Cancelled'], '[]'),
  ('documents', false, true, array['Draft', 'Available', 'Archived'], '[]'),
  ('meetings', false, true, array['Requested', 'Scheduled', 'Completed', 'Cancelled'], '[]');

create table public.work_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id),
  kind text not null references public.workflow_types(kind),
  title text not null check (length(trim(title)) between 3 and 160),
  details text not null check (length(trim(details)) between 3 and 8000),
  status text not null,
  parent_id uuid references public.work_items(id),
  due_at timestamptz,
  amount numeric(14,2) check (amount > 0),
  currency text check (currency in ('PKR', 'USD', 'GBP', 'EUR')),
  proof_path text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((amount is null) = (currency is null))
);
create index work_items_workspace_kind on public.work_items (workspace_id, kind, created_at desc);
create index work_items_kind_created on public.work_items (kind, created_at desc);
create index work_items_parent on public.work_items (parent_id);

create table public.work_notes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.work_items(id),
  body text not null check (length(trim(body)) between 1 and 4000),
  internal boolean not null default false,
  staff_author boolean not null default false,
  author_id uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index work_notes_item on public.work_notes (item_id, created_at);

create table public.workspace_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id),
  item_id uuid references public.work_items(id),
  actor_id uuid references auth.users(id) on delete set null,
  event text not null,
  from_status text,
  to_status text,
  internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index workspace_events_recent on public.workspace_events (workspace_id, id desc);
create index workspace_events_item on public.workspace_events (item_id, id desc);

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.staff_roles enable row level security;
alter table public.workflow_types enable row level security;
alter table public.work_items enable row level security;
alter table public.work_notes enable row level security;
alter table public.workspace_events enable row level security;
revoke all on public.workspaces, public.workspace_members, public.staff_roles,
  public.workflow_types, public.work_items, public.work_notes, public.workspace_events from anon, authenticated;
grant select on public.workspaces, public.workspace_members, public.staff_roles,
  public.workflow_types, public.work_items, public.work_notes, public.workspace_events to authenticated;
grant insert (workspace_id, user_id, role), update (role), delete on public.workspace_members to authenticated;
grant insert (workspace_id, kind, title, details, parent_id, due_at, amount, currency),
  update (title, details, due_at, status, proof_path) on public.work_items to authenticated;
grant insert (item_id, body, internal) on public.work_notes to authenticated;

create function nexovanta_private.staff() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.staff_roles where user_id = (select auth.uid())) $$;

create function nexovanta_private.admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.staff_roles where user_id = (select auth.uid()) and role = 'admin') $$;

create function nexovanta_private.member_role(target uuid) returns text
language sql stable security definer set search_path = ''
as $$ select role from public.workspace_members where workspace_id = target and user_id = (select auth.uid()) $$;

create function nexovanta_private.can_read_item(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.work_items i join public.workflow_types t using (kind)
    where i.id = target and ((select nexovanta_private.staff()) or
      (not t.internal and i.status <> 'Draft' and nexovanta_private.member_role(i.workspace_id) is not null))
  )
$$;

create function nexovanta_private.can_upload(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.work_items i where i.id = target and
    (((select nexovanta_private.staff()) and i.kind in ('documents','contracts','quotations')) or
      (nexovanta_private.member_role(i.workspace_id) in ('owner','manager','member') and
        ((i.kind = 'payments' and i.status in ('Awaiting payment','Correction required')) or
         (i.kind = 'documents' and i.status = 'Available'))))
  )
$$;

create function nexovanta_private.object_item(object_name text) returns uuid
language sql immutable set search_path = ''
as $$
  select case when split_part(object_name, '/', 1) ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
    then split_part(object_name, '/', 1)::uuid end
$$;

create function nexovanta_private.create_workspace(workspace_name text, workspace_kind text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare account uuid := auth.uid();
declare target uuid;
begin
  if account is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception 'A verified account is required';
  end if;
  if workspace_kind = 'personal' then
    insert into public.workspaces(name, kind, created_by) values ('Personal workspace', 'personal', account)
    on conflict (created_by) where kind = 'personal' do nothing;
    select id into strict target from public.workspaces where created_by = account and kind = 'personal';
  elsif workspace_kind = 'organization' then
    insert into public.workspaces(name, kind, created_by) values (trim(workspace_name), 'organization', account)
    returning id into target;
  else
    raise exception 'Unknown workspace kind';
  end if;
  insert into public.workspace_members(workspace_id, user_id, role) values (target, account, 'owner')
  on conflict (workspace_id, user_id) do nothing;
  return target;
end
$$;

create function public.create_workspace(workspace_name text, workspace_kind text) returns uuid
language sql security invoker set search_path = ''
as $$ select nexovanta_private.create_workspace(workspace_name, workspace_kind) $$;

create policy workspaces_read on public.workspaces for select to authenticated
using ((select nexovanta_private.staff()) or nexovanta_private.member_role(id) is not null);
create policy members_read on public.workspace_members for select to authenticated
using ((select nexovanta_private.staff()) or nexovanta_private.member_role(workspace_id) is not null);
create policy members_add on public.workspace_members for insert to authenticated
with check (nexovanta_private.member_role(workspace_id) = 'owner' and role <> 'owner'
  and exists (select 1 from public.workspaces w where w.id = workspace_id and w.kind = 'organization'));
create policy members_change on public.workspace_members for update to authenticated
using (nexovanta_private.member_role(workspace_id) = 'owner' and role <> 'owner')
with check (nexovanta_private.member_role(workspace_id) = 'owner' and role <> 'owner');
create policy members_remove on public.workspace_members for delete to authenticated
using (nexovanta_private.member_role(workspace_id) = 'owner' and role <> 'owner');
create policy staff_self on public.staff_roles for select to authenticated using (user_id = (select auth.uid()));
create policy types_read on public.workflow_types for select to authenticated using (true);

create policy items_read on public.work_items for select to authenticated
using ((select nexovanta_private.staff()) or
  (status <> 'Draft' and nexovanta_private.member_role(workspace_id) is not null and
   exists (select 1 from public.workflow_types t where t.kind = work_items.kind and not t.internal)));
create policy items_add on public.work_items for insert to authenticated
with check ((select nexovanta_private.staff()) or
  (nexovanta_private.member_role(workspace_id) in ('owner','manager','member') and
   exists (select 1 from public.workflow_types t where t.kind = work_items.kind and t.customer_create)));
create policy items_change on public.work_items for update to authenticated
using ((select nexovanta_private.staff()) or
  (nexovanta_private.member_role(workspace_id) in ('owner','manager','member') and nexovanta_private.can_read_item(id)))
with check ((select nexovanta_private.staff()) or
  (nexovanta_private.member_role(workspace_id) in ('owner','manager','member') and status <> 'Draft'));

create policy notes_read on public.work_notes for select to authenticated using (
  nexovanta_private.can_read_item(item_id) and (not internal or (select nexovanta_private.staff())));
create policy notes_add on public.work_notes for insert to authenticated with check (
  nexovanta_private.can_read_item(item_id) and ((select nexovanta_private.staff()) or
    (not internal and exists (select 1 from public.work_items i where i.id = item_id and
      nexovanta_private.member_role(i.workspace_id) in ('owner','manager','member')))));

create policy events_read on public.workspace_events for select to authenticated using (
  (select nexovanta_private.admin()) or
  (not internal and ((select nexovanta_private.staff()) or nexovanta_private.member_role(workspace_id) is not null)
    and (item_id is null or nexovanta_private.can_read_item(item_id))));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('workspace-files', 'workspace-files', false, 3145728, array['application/pdf','image/jpeg','image/png','image/webp']);
create policy nx_files_read on storage.objects for select to authenticated
using (bucket_id = 'workspace-files' and nexovanta_private.can_read_item(nexovanta_private.object_item(name)));
create policy nx_files_add on storage.objects for insert to authenticated with check (
  bucket_id = 'workspace-files' and nexovanta_private.can_upload(nexovanta_private.object_item(name))
  and array_length(storage.foldername(name), 1) = 1
  and storage.filename(name) ~ '^[a-zA-Z0-9._-]{1,160}$');
create policy nx_files_discard on storage.objects for delete to authenticated using (
  bucket_id = 'workspace-files' and owner_id = (select auth.uid())::text
  and nexovanta_private.can_upload(nexovanta_private.object_item(name))
  and not exists (select 1 from public.work_items i where i.proof_path = name));

create function nexovanta_private.validate_item() returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare definition public.workflow_types%rowtype;
declare parent public.work_items%rowtype;
declare employee boolean := nexovanta_private.staff();
begin
  select * into strict definition from public.workflow_types where kind = new.kind;
  if tg_op = 'INSERT' then
    new.status := case when new.kind = 'documents' then 'Available' else definition.states[1] end;
    if new.parent_id is not null then
      select * into parent from public.work_items where id = new.parent_id;
      if not found or parent.workspace_id <> new.workspace_id or
        (not definition.internal and exists (select 1 from public.workflow_types t where t.kind = parent.kind and t.internal)) then
        raise exception 'Invalid related record';
      end if;
    end if;
    if new.kind = 'milestones' and parent.kind is distinct from 'projects' then
      raise exception 'A milestone must belong to a project';
    end if;
    if new.kind = 'payments' and new.amount is null then
      raise exception 'A payment requires an amount';
    end if;
    if not employee and (new.amount is not null or (new.due_at is not null and new.kind <> 'meetings')) then
      raise exception 'Only Nexovanta can set commercial terms or delivery targets';
    end if;
    return new;
  end if;

  if not (new.status = any(definition.states)) then
    raise exception 'Invalid status';
  end if;
  if not employee and (new.title, new.details, new.due_at) is distinct from (old.title, old.details, old.due_at) then
    raise exception 'Only Nexovanta can revise this record';
  end if;
  if new.kind = 'payments' then
    if new.proof_path is distinct from old.proof_path then
      if employee or old.status not in ('Awaiting payment','Correction required') or new.status <> 'Proof submitted' or
        not exists (select 1 from storage.objects o where o.bucket_id = 'workspace-files' and o.name = new.proof_path
          and o.owner_id = (select auth.uid())::text and nexovanta_private.object_item(o.name) = new.id) then
        raise exception 'Attach payment proof before submitting';
      end if;
    elsif new.status is distinct from old.status then
      if not employee or not (
        (old.status = 'Proof submitted' and new.status in ('Verified','Correction required','Cancelled')) or
        (old.status in ('Awaiting payment','Correction required') and new.status = 'Cancelled')
      ) then raise exception 'Invalid payment transition'; end if;
    end if;
  elsif new.proof_path is distinct from old.proof_path or (not employee and new.status is distinct from old.status
    and not (definition.customer_transitions @> jsonb_build_array(jsonb_build_array(old.status, new.status)))) then
    raise exception 'This action is unavailable';
  end if;
  if old.status <> 'Draft' and new.status = 'Draft' then raise exception 'An issued record cannot return to draft'; end if;
  new.updated_at := now();
  return new;
end
$$;

create function nexovanta_private.note_author() returns trigger
language plpgsql set search_path = ''
as $$ begin new.staff_author := nexovanta_private.staff(); return new; end $$;

create function nexovanta_private.audit_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare entity jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
declare item public.work_items%rowtype;
declare target uuid;
declare item_ref uuid;
declare hidden boolean := false;
declare activity text;
declare prior text;
declare next_state text;
begin
  case tg_table_name
    when 'work_items' then
      item := new;
      activity := case when tg_op = 'INSERT' then 'Record created'
        when old.status is distinct from new.status then 'Status changed' else 'Record updated' end;
      if tg_op = 'UPDATE' then prior := old.status; end if;
      next_state := new.status;
    when 'work_notes' then
      select * into strict item from public.work_items where id = new.item_id;
      activity := 'Message added';
      hidden := new.internal;
    when 'workspaces' then
      target := new.id;
      activity := 'Workspace created';
    when 'workspace_members' then
      target := (entity->>'workspace_id')::uuid;
      activity := case tg_op when 'INSERT' then 'Member added' when 'DELETE' then 'Member removed' else 'Member role changed' end;
  end case;
  if item.id is not null then
    target := item.workspace_id;
    item_ref := item.id;
    hidden := hidden or item.status = 'Draft' or exists (select 1 from public.workflow_types where kind = item.kind and internal);
  end if;
  insert into public.workspace_events(workspace_id, item_id, actor_id, event, from_status, to_status, internal)
  values (target, item_ref, auth.uid(), activity, prior, next_state, hidden);
  return null;
end
$$;

create trigger validate_item before insert or update on public.work_items for each row execute function nexovanta_private.validate_item();
create trigger note_author before insert on public.work_notes for each row execute function nexovanta_private.note_author();
create trigger audit_item after insert or update on public.work_items for each row execute function nexovanta_private.audit_change();
create trigger audit_note after insert on public.work_notes for each row execute function nexovanta_private.audit_change();
create trigger audit_workspace after insert on public.workspaces for each row execute function nexovanta_private.audit_change();
create trigger audit_membership after insert or update or delete on public.workspace_members for each row execute function nexovanta_private.audit_change();

revoke execute on all functions in schema nexovanta_private from public, anon, authenticated;
grant execute on function nexovanta_private.staff(), nexovanta_private.admin(), nexovanta_private.member_role(uuid),
  nexovanta_private.can_read_item(uuid), nexovanta_private.can_upload(uuid), nexovanta_private.object_item(text),
  nexovanta_private.create_workspace(text,text) to authenticated;
revoke execute on function public.create_workspace(text,text) from public, anon;
grant execute on function public.create_workspace(text,text) to authenticated;
