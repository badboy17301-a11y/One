insert into public.workflow_types (kind, internal, customer_create, states, customer_transitions) values
  ('sites', false, true, array['Active','Archived'], '[]'),
  ('reviews', false, true, array['Received','Acknowledged'], '[]'),
  ('assignments', true, false, array['Assigned','In progress','Completed','Cancelled'], '[]');

create function nexovanta_private.validate_delivery_record() returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare parent_kind text;
declare parent_status text;
begin
  if tg_op = 'UPDATE' then
    if old.kind in ('quotations','contracts') and old.status <> 'Draft'
      and (new.title, new.details, new.due_at) is distinct from (old.title, old.details, old.due_at) then
      raise exception 'Create a linked revision to preserve the issued record';
    end if;
    return new;
  end if;
  if new.kind in ('reviews','assignments') then
    select kind, status into parent_kind, parent_status from public.work_items where id = new.parent_id;
    if not found then raise exception 'Select the work being reviewed or assigned'; end if;
    if new.kind = 'reviews' and not (
      (parent_kind in ('projects','requests') and parent_status = 'Completed') or
      (parent_kind = 'tickets' and parent_status in ('Resolved','Closed'))
    ) then raise exception 'Complete the work before submitting a review'; end if;
  end if;
  return new;
end
$$;
create trigger validate_delivery_record before insert or update on public.work_items
for each row execute function nexovanta_private.validate_delivery_record();
revoke execute on function nexovanta_private.validate_delivery_record() from public, anon, authenticated;

create or replace function nexovanta_private.can_upload(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.work_items i where i.id = target and
    (((select nexovanta_private.staff()) and i.kind in ('documents','contracts','quotations')) or
      (nexovanta_private.member_role(i.workspace_id) in ('owner','manager','member') and
        ((i.kind = 'payments' and i.status in ('Awaiting payment','Correction required')) or
         (i.kind = 'documents' and i.status = 'Available') or
         (i.kind = 'contracts' and i.status in ('Sent for review','Under review')))))
  )
$$;
