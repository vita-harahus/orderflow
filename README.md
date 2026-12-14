# OrderFlow

**An internal order-tracking app that replaces the shared Excel file a small wholesale team was outgrowing.**

Sales enter orders, the warehouse picks and ships them, and the owner sees what is late and what the month looks like. Every change is logged, every role sees only what it should, and the old spreadsheet can be imported in a few clicks.

> Demo company: _Northbolt Supply_, a fastener and fixings wholesaler. All data is made up.

![Dashboard](docs/screenshots/dashboard-owner.png)

## Try it

**Live demo: [vita-harahus.github.io/orderflow](https://vita-harahus.github.io/orderflow/)**. Pick a demo account on the sign-in page, no sign-up needed.

Or run it locally:

```bash
npm install
npm run dev
```

Then open `http://localhost:5173` and pick a demo account. No accounts, keys or servers needed: in demo mode the data lives in your browser, and **Reset demo** in the sidebar brings it back.

| Account                    | Role      | What they can do                                                |
| -------------------------- | --------- | --------------------------------------------------------------- |
| `owner@orderflow.demo`     | Owner     | Everything: dashboard, import, team, prices, moving back a step |
| `sales@orderflow.demo`     | Sales     | Create and edit their orders, confirm them, start picking       |
| `mia@orderflow.demo`       | Sales     | Same as above, to show that each rep sees only their customers  |
| `warehouse@orderflow.demo` | Warehouse | Pick list and board; ship and close orders; never sees money    |

Password for all of them: `demo1234`.

## The problem

The team ran on one Excel file: a tab per month, colour-coded rows, "DO NOT SORT!!" in the header. It broke in the usual ways:

- Two people edited the same row and one change was lost.
- Nobody knew who moved an order to "shipped" or when.
- Warehouse staff could see prices and margins they should not.
- Late orders were found when the customer called.
- The owner rebuilt the same monthly numbers by hand.

## The solution

| Screen            | What it does                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------- |
| **Dashboard**     | Revenue this month, open and late orders, orders by stage, top customers, weekly trend   |
| **Orders**        | Search, filter by stage, rep or "late only", sort, open any order                        |
| **Order details** | Items and totals, the next allowed step, full history of who did what                    |
| **Board**         | Kanban by stage; the warehouse works from here                                           |
| **New order**     | Customer, items from the catalogue, due date; or paste a customer's email (see AI below) |
| **Customers**     | Each rep's customers with open orders, order count and booked total                      |
| **Products**      | Catalogue with SKUs and prices (prices hidden from the warehouse)                        |
| **Import**        | Upload the old Excel file, match its columns, check the preview, import                  |
| **Team**          | Who has which role                                                                       |

### Order flow

```
new → confirmed → picking → shipped → done
       (sales, owner)        (warehouse, owner)
```

Only the next step is offered. Moving an order to picking assigns it to the warehouse. The owner can move an order one step back if someone clicked too early. Orders can be edited only while they are new or confirmed, and each edit is written to the history ("Changed due date Dec 18 → Dec 20").

## AI features (the human always confirms)

1. **Order from an email.** Paste a customer's email ("Hi, please send 300 M10 anchors and 50 threaded rods, we need them by Friday") and get a draft order with the customer, items, quantities and date filled in. Nothing is saved until a person checks it and presses Create order.
2. **Column matching on import.** The importer guesses which column of the old spreadsheet is the order number, customer, SKU, qty and so on. Every guess can be changed before import.
3. **Weekly summary.** A short plain-English note for the owner: what shipped, what is late, which customers grew.

In demo mode these run on a small rule-based stand-in so the app works offline. With Supabase connected they call Claude through the `ai` Edge Function: the API key stays on the server, the function checks the user's role, reads only data that user may see, validates the model's answer against a schema and is rate-limited.

## Security

Roles are enforced in the database, not just hidden in the UI:

- **Row Level Security** on every table: sales see only their own customers' orders, the warehouse sees only orders that reached picking and never sees prices.
- **Triggers** block illegal stage jumps, lock fields once an order is past confirmed and write every change to `order_events`.
- **RPCs** (`create_order`, `set_order_status`) do the multi-step writes in one transaction.

`supabase/tests/rls.sql` runs 36 checks across the three roles against a real Postgres (with a small stand-in for Supabase Auth). Run them with `npm run test:rls` (needs Postgres 16 installed locally; it starts a throwaway database).

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Radix primitives, Recharts, React Router
- **Backend:** Supabase (Postgres, Auth, Row Level Security, Edge Functions)
- **AI:** Claude via the Anthropic SDK, structured output validated with Zod
- **Import:** `read-excel-file`
- **Tests:** Vitest + Testing Library (51 tests), SQL checks for every role

```
src/
  pages/            one file per screen
  components/ui/    buttons, fields, cards, dialogs (restyle here)
  lib/api/          demo backend and Supabase backend, same interface
  lib/ai/           demo stand-in and remote (Edge Function) client
  lib/importer.ts   spreadsheet → draft orders, pure and tested
supabase/
  migrations/       schema, triggers, RPCs, RLS
  functions/ai/     Edge Function that talks to Claude
  seed.sql          the same demo data for a real database
tests/              unit and screen tests
```

## How it was built

I designed the screens and the flows, then built the app with Claude Code: React and TypeScript on the front, Supabase for data and access rules. I set the scope, the roles and the edge cases (late orders, two reps on one customer, a messy legacy file) and checked every screen in each role.

## Change the look

All colours, radii and shadows are design tokens in `src/index.css` (`@theme` block). Change them there and every screen follows. Shared pieces live in `src/components/ui/`.

## Connect your own Supabase (optional)

1. Create a project at supabase.com and copy its URL and anon key into `.env` (see `.env.example`).
2. Apply the schema: `supabase link --project-ref <your-ref>` then `supabase db push`.
3. Load demo data: run `supabase/seed.sql` in the SQL editor (regenerate it with `npm run seed:sql`).
4. For AI features, set the server secrets and deploy the function:
   ```bash
   supabase secrets set ANTHROPIC_API_KEY=<your key> ANTHROPIC_MODEL=<a current Claude model ID>
   supabase functions deploy ai
   ```
5. `npm run dev` now uses Supabase. Sign in with the same demo emails and `demo1234`.

## Scripts

| Command               | What it does                                 |
| --------------------- | -------------------------------------------- |
| `npm run dev`         | Start the app                                |
| `npm run build`       | Type-check and build                         |
| `npm test`            | Unit and screen tests                        |
| `npm run test:rls`    | Role checks against a throwaway Postgres     |
| `npm run typecheck`   | App and Edge Function types                  |
| `npm run screenshots` | Save case screenshots to `docs/screenshots/` |

Screenshots need a browser once: `npx playwright install chromium`.

## What I would build next

- Email and Slack alerts for late orders
- Partial shipments and back orders
- Customer portal to check order status
- Invoices from shipped orders
