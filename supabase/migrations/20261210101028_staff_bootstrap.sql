create table nexovanta_private.staff_approvals (
  verified_email text primary key check (verified_email = lower(trim(verified_email))),
  role text not null check (role in ('operator','admin'))
);
revoke all on table nexovanta_private.staff_approvals from public, anon, authenticated;

create function nexovanta_private.assign_approved_staff() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare approved_role text;
begin
  if new.email_confirmed_at is null or new.email is null then return new; end if;
  delete from nexovanta_private.staff_approvals
    where verified_email = lower(new.email) returning role into approved_role;
  if approved_role is not null then
    insert into public.staff_roles (user_id, role) values (new.id, approved_role)
    on conflict (user_id) do nothing;
  end if;
  return new;
end
$$;
revoke execute on function nexovanta_private.assign_approved_staff() from public, anon, authenticated;

create trigger nexovanta_assign_approved_staff
after insert or update of email, email_confirmed_at, last_sign_in_at on auth.users
for each row execute function nexovanta_private.assign_approved_staff();
