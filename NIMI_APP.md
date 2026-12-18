# Twenty — Open-Source CRM

Twenty is a local-first modern B2B customer relationship management workspace adapted from the open-source (AGPL-3.0) upstream [Twenty](https://github.com/twentyhq/twenty) project. Manage People, Companies, Opportunities, and linked Tasks & Notes in a calm, dense interface—with all CRM data stored locally on your device.

## First Steps

1. **Explore a ready-to-use B2B pipeline** — Twenty launches offline with a starter workspace containing 6 Companies, 10 People, 8 Opportunities distributed across every pipeline stage, and linked Tasks & Notes.
2. **Manage Opportunities on the Kanban board** — Track deals across **Incoming**, **Meeting**, **Proposal**, **Negotiation**, **Won**, and **Lost**. Move opportunities between stages using card controls or drag-and-drop and watch open pipeline value, weighted forecast, closed-won revenue, and win rate recalculate immediately. Switch between **Board** and **Table** views anytime.
3. **Inspect and edit linked records** — Click any Person, Company, or Opportunity to open the right-hand Record Detail slide-over. Edit fields inline, navigate across related records, add timestamped timeline notes, and track follow-up tasks directly on the record.
4. **Import, export, and back up your data** — Open **Import & Backup** from the sidebar to export People, Companies, or Opportunities as CSV, import contacts or companies from CSV, or save and restore full JSON workspace backups.

## Optional AI CRM Assistant (Nimi Runtime)

Click **AI Assistant** in the top bar whenever you want on-demand AI assistance powered by your connected Nimi PC (`crm_analyst` slot):

- **Notes → CRM Record & Deal Extractor** — Paste raw discovery call notes or an email summary (or click **Load sample note**) to extract a structured Company, Person, Opportunity, and follow-up Task, review the fields, and commit them to your workspace with one click (**Save to CRM**).
- **Pipeline Health & Follow-up Drafter** — Analyze active opportunities and stale deals to surface priority risks, recommended next actions, and ready-to-send personalized outreach email drafts.

If Nimi is disconnected or the `crm_analyst` slot is not configured yet, clicking an AI action opens Nimi Center to guide setup without clearing or interrupting your local CRM workspace.

## Cross-App Integration

When connected to Nimi Runtime, Twenty passively provides `io.github.nimiplatform.twenty.crm.v1` with two read-only operations so permitted Nimi apps and agents can query your local CRM:

- `crm.list_opportunities` — Lists opportunities with company and point-of-contact details, stage, deal amount, weighted value, close date, and pipeline forecast totals.
- `crm.list_contacts` — Lists people with linked company metadata, email, role, city, tags, and open deal counts.

## Data & Privacy

- All Companies, People, Opportunities, Tasks, and Notes are saved locally in browser `localStorage` on your device.
- No third-party CRM server, telemetry, or external account is required or contacted directly by the app.
- Only the call notes or active pipeline summary you explicitly submit inside the **AI CRM Assistant** drawer is sent to your configured Nimi Runtime model.

## Limitations

- This standalone desktop and web edition runs entirely client-side without requiring Twenty's NestJS, PostgreSQL, or Redis server stack or multi-user authentication; real-time multi-device team sync and enterprise server features are not included.
- Local data is scoped to the current browser profile or app origin; export a JSON backup before clearing site data.

## Help & Upstream Project

- Twenty Nimi adaptation & issue tracker: https://github.com/nimiplatform/twenty/issues
- Upstream Twenty repository (AGPL-3.0): https://github.com/twentyhq/twenty
- Upstream Twenty documentation: https://docs.twenty.com
