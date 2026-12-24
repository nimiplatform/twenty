# Twenty — Native CRM Companion

Connect directly to your real **Twenty Cloud** (`https://api.twenty.com`) or self-hosted **Twenty CRM** instance over the official **Twenty Core REST API** (`/rest/companies`, `/rest/people`, `/rest/opportunities`, `/rest/notes`, `/rest/tasks`) to browse and search accounts, contacts, and deals, log real notes and tasks with server persistence, and consult the on-demand **AI CRM Brief & Follow-Up Assistant**.

## What you can do today

- **Authenticated Twenty CRM REST API Connection**: Connect with your Twenty server URL and workspace API key (`Authorization: Bearer <key>`). The Electron main-process proxy verifies connectivity against `GET /rest/companies?limit=1` and injects the Bearer key strictly for your allowlisted server origin.
- **Browse & Search Live CRM Records**: Inspect real companies (`/rest/companies`), people (`/rest/people`), opportunities pipeline (`/rest/opportunities`), notes (`/rest/notes`), and tasks (`/rest/tasks`) directly from your Twenty server with zero local mock seeding.
- **Log Real Notes, Tasks & Deal Updates**: Create new notes (`POST /rest/notes`), create tasks (`POST /rest/tasks`), update task status (`PATCH /rest/tasks/{id}`), or update opportunity stages (`PATCH /rest/opportunities/{id}`) through explicit user confirmation enforced by the main-process proxy.
- **Advisory AI CRM Brief & Follow-Up Assistant**: Use Nimi's `crm_analyst` text slot on demand to synthesize account briefs, review open pipeline risks, or draft personalized follow-up notes. Contact emails and phone numbers are stripped from AI context by default, and the assistant never modifies CRM records or sends emails automatically.

## Companion scope vs. full upstream server

- This Nimi app is a **lightweight native REST API companion**, not a bundled NestJS, PostgreSQL, or Redis Twenty server. Custom object schema modeling, email/calendar sync, workflows, webhooks, and workspace RBAC administration remain hosted on your Twenty CRM server.
- Startup is strictly disconnected — zero demo companies, people, or deals are seeded locally.

## Setup and sign-in

- No Nimi sign-in is required to connect to your Twenty CRM server and manage notes or tasks.
- Connecting to Nimi PC is requested only on demand when invoking the **AI CRM Brief & Follow-Up Assistant** (`crm_analyst` text slot).

## Data, contact PII, credentials, and privacy

- **API Key Protection**: Your Twenty Bearer API key is encrypted with Electron `safeStorage` inside the Nimi Host profile (`twenty-companion/connection.json`, atomic `0600` writes) and injected solely by the origin-allowlisted main-process proxy. When OS encryption is unavailable, the key stays in session-only memory and is never written in plaintext.
- **Fail-Closed Contact PII Cleanup**: CRM records (names, emails, phones, deal amounts, and notes) stay exclusively in memory and are never written to browser `localStorage`. On disconnect, Nimi sign-out, access revocation (`snapshot.revoked`), or account switch (`view.viewKey` change), in-flight requests and AI streams abort immediately and all credentials, CRM records, and drafts are wiped.

## Limits and help

- Destructive record deletions (`DELETE`) are blocked by the companion proxy by default; delete or merge records in your Twenty web UI.
- Adapted under the AGPL-3.0-only license from [twentyhq/twenty](https://github.com/twentyhq/twenty). Report Nimi companion issues on the [Nimi issue tracker](https://github.com/nimiplatform/nimi/issues).
