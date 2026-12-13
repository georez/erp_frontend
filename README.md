This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Environment variables

The frontend reads three environment variables. Locally, put them in `frontend/.env.local`; it is gitignored
(`.env*` in `.gitignore`), so secrets never reach git. Next.js reads the file when the dev server or
`next start` starts, so **restart after changing it**. None of these variables start with `NEXT_PUBLIC_`, so
they stay on the server and are never sent to the browser.

```properties
# frontend/.env.local
REPORT_SIGNING_SECRET=<same value as report.signing.secret in backend/secrets.properties>
# COOKIE_SECURE=true   # only when the app is served over HTTPS
# BACKEND_URL=http://backend:4000   # only when the backend isn't at http://127.0.0.1:4000 (e.g. in Docker)
```

| Variable | Required | Used by | What it is |
|---|---|---|---|
| `REPORT_SIGNING_SECRET` | yes | `src/app/custom/api/report/[reportName]/execute/route.js` | Shared with the backend: the report route signs each report request with it (HMAC-SHA256), and the backend rejects unsigned or wrongly signed requests. |
| `COOKIE_SECURE` | no (default off) | `src/proxy.js`, `src/utils/csrfTokens.js` | `true` marks the auth cookies and the CSRF secret cookie as Secure (sent over HTTPS only). |
| `BACKEND_URL` | no (default `http://127.0.0.1:4000`) | `src/utils/backend.js` | Where the Next.js server reaches the backend. Also needed by `next build`. |

### `REPORT_SIGNING_SECRET`

Must be **exactly** the same value as `report.signing.secret` in `backend/secrets.properties`. Don't generate a
new one here; copy the backend's value (from the `backend` folder in Git Bash):

```bash
grep '^report.signing.secret=' secrets.properties | cut -d= -f2-
```

If the backend doesn't have one yet, generate it with `openssl rand -hex 32 | tr -d '\r\n'` and put the same
value in both files (see `backend/README.md`).

- **If it's missing:** running a report returns `500 Report signing is not configured`.
- **If it doesn't match the backend:** every report fails with `403 Invalid report signature`. After changing
  it, restart both the frontend and the backend.

### `COOKIE_SECURE`

Leave it unset for local development over plain HTTP: browsers don't send Secure cookies over HTTP, so login
would stop working. Set `COOKIE_SECURE=true` wherever the app is served over HTTPS, **together with**
`app.cookies.secure=true` in the backend. The backend sets the same cookies on login and refresh, and the two
must agree.

### `BACKEND_URL`

Where the Next.js server reaches the backend. Defaults to `http://127.0.0.1:4000`, matching the backend's
`server.address` and `server.port`; in Docker it's the backend's service name, e.g. `http://backend:4000`. Used by
the `/api` rewrite (`next.config.mjs`), `src/proxy.js` and the report route, all through `src/utils/backend.js`.

- **Set it for `next build` as well as at runtime:** Next.js fixes rewrites when the app is built, so the `/api`
  rewrite keeps the address `next build` saw. The proxy and the report route read it when the server runs.

### Client IP (behind Apache)

Apache adds the client's IP in `X-Forwarded-For`. Requests through the `/api` rewrite pass it on unchanged, and
the requests the Next.js server makes itself (`src/proxy.js`, the report route) copy it, with the browser's
`User-Agent`, using `browserHeaders`, so the backend sees the client's IP on every request. The backend only believes the
header from the Next.js server's address (`server.tomcat.remoteip.internal-proxies`, see `backend/README.md`), so
the Next.js server must only be reachable through Apache: anyone who can reach it directly can send their own
`X-Forwarded-For`.

## CSRF protection

Every POST/PUT/DELETE/PATCH must carry a CSRF token in the `x-csrf-token` header, or `src/proxy.js` rejects it with
`403 Invalid CSRF token` (marked with an `x-csrf-rejected: true` header). Server Actions are left to Next.js, which
checks their `Origin`.

- **Each browser has its own secret**, in the httpOnly cookie `csrf_secret`: the proxy sets it on the first page load
  (or the `/csrf` route, if that comes first). Tokens from `/csrf` are made from that secret and only valid with it,
  so a token obtained in one browser is useless in another. One secret has any number of valid tokens, so tabs of
  the same browser don't interfere. No server-side secret or configuration is needed (`src/utils/csrfTokens.js`).
- **In the browser, use `csrfFetch`** for every changing request: `useContext(AuthContext).csrfFetch` in the
  dashboard, `createCsrfFetch()` outside it (the login page). It fetches a token on first use, and if the proxy
  rejects it (an expired or cleared secret cookie, a token from before a deployment), it gets a new token and sends
  the request once more (`src/utils/csrfClientUtils.js`).
- **Tests:** `npm test` covers the token rules and `csrfFetch`. Two scripts check the proxy and the `/csrf` route in a
  real server, see below.

### Checking CSRF against a running server

The unit tests can't reach `src/proxy.js` or the `/csrf` route, so two scripts check them in a real server. Both do
the same: after a build, they start `next start` on port 3100, play two browsers against it (each with its own
cookies) and stop the server again, however the run ends. No backend is needed.

```bash
npm run build                # once, and after code changes

npm run check:csrf           # Node version (scripts/check-csrf.mjs), uses the Node test runner
bash scripts/check-csrf.sh   # bash version, for a shell without npm (a server, CI); needs bash and curl
```

Set `CHECK_CSRF_PORT` to use another port, e.g. `CHECK_CSRF_PORT=3200 bash scripts/check-csrf.sh`. Both refuse to
start without a build, or if the port is already in use. They check that:

- the first page load gives the browser one `csrf_secret` cookie, httpOnly and `SameSite=Lax`;
- `/csrf` reuses that secret (no new cookie), and each tab gets a different token that passes;
- `/csrf` creates the secret itself when it's the browser's first request, once;
- a token from another browser is rejected, with `x-csrf-rejected: true` so `csrfFetch` retries;
- a token without the cookie, the cookie without a token, and a made-up token are rejected;
- `GET` requests need no token.

A request that passes the CSRF check is sent as `POST /csrf`, which the route answers with 405 (it only has `GET`),
so a 405 means "passed" and the proxy's 403 means "rejected".

`.gitattributes` keeps `*.sh` files at LF line endings, so the bash script still runs after a checkout on Windows.

## Error messages

The backend reports an error a user can cause with a code and its details
(`{ errorCode: "LINE_NEEDS_CUSTOMER", errorParams: { line: 2, … }, errorMessage: "<English>" }`, see "Error messages"
in `backend/README.md`). `src/utils/errorMessages.js` holds the Arabic message for every code, with its params as
`{placeholders}` (`'السطر {line}: …'`), and `errorMessageFromBody` picks the one to show: the code's message with its
params filled in, else the backend's English `errorMessage` (no code, a code this file doesn't know, or a param the
message needs is missing), else a fallback. Read errors through it (`readErrorMessage` in `src/utils/fetchJson.js`
does), never `errorMessage` directly.

`errorMessages.test.mjs` holds a copy of the backend's codes and the params each comes with (its `ErrorCode` enum) and
checks that every code has a message and that each message's placeholders are exactly its code's params. When a code
is added or its params change in the backend, update the copy and the message together.

## Permissions

The backend checks every request against the user's permissions, one per endpoint (see "Users and permissions" in
`backend/README.md`); the frontend only offers what the user may do. `usePermissions()` (`src/utils/usePermissions.js`)
reads them once (`GET /api/me/permissions`) and answers `has("POST /api/sales-invoices/{id}/post")`.

- **The menu** (`components/dashboard/menuLinks.js`) shows a link to a user with any of its permissions: a form's
  metadata, a report's metadata, a document's `GET {api}/{id}` or `POST {api}`, a page's own. A module without a link
  left is left out.
- **Document actions** (`DocumentActions`, given `api={doc.api}`): posting, a step (`endpoint: '/batches-phase'`),
  deleting a draft, saving a new cash document, reversing, printing (`GET {api}/{id}/print`) are disabled without their
  permission (`Permitted`); ترحيل مباشر also without `sales:post-without-batches`.
- **Users and roles** (`components/users/`): the users page (role, own permissions, password, disabling, sessions),
  the roles page, the permission checkbox tree (module, screen, endpoint) and the "change my password" dialog, opened
  from the menu's header. The login history is the report `loginEventsReport`.

## Printed documents

A document's printout is a page of its own, `/print/<document>/<id>` (`src/app/(print)/`), opened in a new tab by the
form's طباعة button (`DocumentActions`' `onPrint`). It has its own layout, without the dashboard or MUI, so the browser
lays it out predictably: `print.css` sets A5 portrait paper, and `components/print/PrintDocument.jsx` draws what every
printout shares (the company's details and logo from the settings page, the customer or supplier, the مسودة mark on a
draft or معكوس on a reversed voucher, the room for the company's stamp, and each page's foot through `@page` margin
boxes: the document's title and number, the customer or supplier, and "صفحة X من Y"). `components/print/printPages.js`
maps each `<document>` to its printout; `ProductLines.jsx` holds the product table and totals that the sales invoice
and return share. A table's column titles repeat on every page; a line and its batches aren't split between pages.

- **Amounts of money are printed without trailing zeros** (`Amount`: prices, values, totals: "66", "61,900.5"). The
  four invoice printouts (sales and purchase invoices and their returns, inside `InvoiceAmounts`) round them half up to
  piasters first (`formatInvoiceAmount`: unit prices and balances too); the other printouts print them exactly, up to
  7 decimals (`formatAmount`), a long one free to break at its decimal point. Quantities and percents (a discount, a
  VAT rate) are printed exactly (`Num`: "16.667", "100"). A customer's or supplier's balance is printed without a
  sign, then the side it's on (`Balance`: "1,200 مدين" owed by them, "94,854.6 دائن" owed to them).
- **A document without VAT** (no line with a VAT rate) leaves out the VAT column and the VAT total.
- **Payments and receipts** print as vouchers (`CashDocumentPrint.jsx`): the amount and in words, who it was paid to or
  received from, the account, the cash box or bank, the reference and the description, and the customer's or
  supplier's balances when the account names one.
- **Documents without a party** read their form's own request (`GET /api/stock-adjustments/{id}`, opening balances,
  journal entries): a stock adjustment prints each batch's balance, count, signed difference and value with the gains,
  losses and net; an opening balance its batches and total value; a journal entry its lines with their parties, its
  source document, and معكوس when it was reversed. These internal documents have no total in words. A journal entry's
  amounts are printed exactly as the books keep them ("1,652.90625", "850").

- **The print dialog opens by itself** once the document, the company's details and the logo have loaded. Add
  `?print=no` to the address to look at the page without it; the toolbar's button prints again. "Save as PDF" in the
  dialog makes a PDF, named after the tab's title (e.g. "فاتورة مبيعات 125").
- **Signed out**, the proxy sends `/print/*` to the sign-in page, as it does `/dashboard/*`.
- **Totals in words** (تفقيط) come from `src/utils/amountInWords.js`: Egyptian pounds and piasters, rounded half up.

## Running it

The backend must be running first (`backend/`, on port 4000), and `.env.local` must have `REPORT_SIGNING_SECRET` (see
above). Then:

```bash
npm install
npm run dev      # http://localhost:3000; sign in as admin
```

Next.js 16 runs one `next dev` per folder: to try a second copy while yours runs, build it standalone instead
(`next build`, then `node .next/standalone/server.js` on another `PORT`, with `.next/static` and `.env.local` copied
next to it). Deploying is in `deploy/` (Docker Compose: PostgreSQL, the backend, this app and Apache); see its README.

## Checks

```bash
npm test         # the unit tests in src/utils/*.test.mjs (node --test); add a new file to the "test" script
npm run lint
```

## Where things are

- `src/app/`: the routes. `(dashboard)`: the dashboard, whose windows are forms, documents and reports, each also on a
  page of its own (`/dashboard/{page}`, `src/utils/urlToComponentMap.jsx`). `(login)`, `(print)` (the printed
  documents), `custom/api/report/` (the signed report route), `csrf`.
- `src/proxy.js`: the CSRF check, and the session check of `/dashboard` and `/print` pages.
- `src/components/forms/`: the generic record form (`SchemaCrud`, built from the backend's metadata) and the documents;
  `forms/document/` has what the documents share (`useDocument`, the request queue, the entry row and grid).
- `src/components/reports/`: the generic report screen and the report pages of their own (statements, the trial
  balance, the chart of accounts, supplier and customer balances).
- `src/components/users/`: the users and roles pages and the permission tree (see "Permissions").
- `src/components/print/`: the printed documents. `src/components/ui/`: the combobox, the confirmation dialog, the
  toasts.
- `src/utils/`: what has no UI (decimals, dates, report queries, error messages), with its tests.

The font is Cairo (`next/font/google`, in the layouts), for Arabic and Latin; the pages are right to left.
