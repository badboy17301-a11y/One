# Nexovanta

Nexovanta is a managed technology services platform founded by Tasneem Ulhaq. The application gives customers one place to request help and track delivery, with a separate operations portal for Nexovanta staff.

## Run locally

Use Node.js 24 and pnpm. Copy `.env.example` to `.env.local` and enter the Nexovanta Supabase project URL and publishable key.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm build
pnpm dev
```

Apply the migrations under `supabase/migrations` to the designated Nexovanta Supabase project before starting the application. The SQL smoke test under `supabase/tests` runs against a migrated test project and rolls back its simulated customer and staff transactions.

## Accounts and release configuration

Set the Supabase Authentication Site URL to the primary public domain. Allow `/auth/confirm` and `/auth/confirm?recover=1` on each authorized origin. The existing public production alias is `https://nexovanta-nine.vercel.app`. Connect a transactional SMTP sender in Supabase for public registration and password recovery. Use the confirmation and recovery links in the browser that requested them when using the default PKCE templates.

The owner of the Supabase project can grant the first staff role after identifying the intended verified account. Use its Auth UUID from the Nexovanta project. Set the role to `admin` for audit access or `operator` for day-to-day delivery.

```sql
insert into public.staff_roles(user_id, role)
values ('VERIFIED-ACCOUNT-UUID', 'admin');
```

A staff approval can also be reserved in the private `nexovanta_private.staff_approvals` table. Supabase consumes an approval only after the corresponding email is verified. Keep these email addresses in the database.

The founder Super Admin can grant or remove Administrator and Operator access under Operations > Staff access. Organization owners add verified customer account references and set the workspace role. User-facing routes use the publishable key and the signed-in user’s session. Database policies enforce workspace isolation, staff workflows and private attachment access.

## Operating the V1 workflows

- The customer dashboard shows required actions, recent updates and service shortcuts. Operations staff can look up an exact reference for customers, workspaces, services and work records.
- Customers and organizations file requests and support tickets, see delivery progress, review commercial records, send messages and export CSV records.
- Nexovanta staff assess requests, create linked projects and milestones, issue quotations, preserve issued terms through linked revisions, track contracts and schedule meetings and site visits.
- Staff record an external payment request with a currency, amount and instructions. The customer attaches proof in the payment record. Staff verify the proof or request a correction.
- Staff manage procurement orders, vendor records, screened talent and delivery partners in internal modules. Hiring and training requests stay visible to the customer. Linked internal assignments stay within operations.
- Customers can maintain organization locations and review completed work. Staff can set delivery targets, with overdue indicators on active requests, tickets, projects and milestones.
- Shared records have a status timeline and in-app activity feed. Operations admins can inspect workspace audit activity.
