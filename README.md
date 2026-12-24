> **Independent Nimi adaptation** of [twentyhq/twenty](https://github.com/twentyhq/twenty)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# Twenty (Nimi App Adaptation)

Local-first open-source B2B CRM workspace adapted for Nimi (`managed-web` + `web`) from the open-source (AGPL-3.0) upstream [twentyhq/twenty](https://github.com/twentyhq/twenty).

- **Upstream Repository**: https://github.com/twentyhq/twenty
- **Baseline Commit**: `90fa9260`
- **License**: GNU Affero General Public License v3.0 (`AGPL-3.0-only`, see [LICENSE](./LICENSE)). All upstream commercial Enterprise Edition modules and files have been excluded from this repository.
- **App ID**: `io.github.nimiplatform.twenty`
- **Dev Port**: `4467`

## Features

- **Core CRM Objects**:
  - **Opportunities**: Interactive 6-stage Kanban pipeline board (*Incoming → Meeting → Proposal → Negotiation → Won / Lost*) with drag-and-drop, quick stage-advance controls, table view toggle, and live weighted pipeline forecast KPIs.
  - **People**: Dense contacts table with linked company chips, email, job title, city, tags, search, and inline creation.
  - **Companies**: Accounts table with domain, ARR, headcount, city/industry, linked contacts, and open deal rollups.
  - **Tasks & Notes**: Tasks and timeline notes linked to any Person, Company, or Opportunity with completion toggles and priority filters.
- **Record Detail Slide-Over**: Inspect and edit any Person, Company, Opportunity, or Task with related records, timeline notes, and linked tasks.
- **Local-First Persistence & Portability**: Realistic starter B2B workspace (6 Companies, 10 People, 8 Opportunities, 6 Tasks, 6 Notes) stored in `localStorage`, plus CSV import/export and full JSON backup/restore.
- **On-Demand Nimi AI CRM Assistant (`crm_analyst`)**:
  - **Call / Email Notes → CRM Record & Deal Extractor**: Parses raw discovery call notes into structured Company, Person, Opportunity, and Task records with 1-click **Save to CRM**.
  - **Pipeline Health & Follow-up Drafter**: Surfaces stale deals, pipeline risk flags, and personalized follow-up email drafts.
- **Cross-App Integration (`integration.provide`)**: Exposes `io.github.nimiplatform.twenty.crm.v1` with `crm.list_opportunities` and `crm.list_contacts`.

## Development

```bash
pnpm install
pnpm run dev:web        # Vite dev server on http://127.0.0.1:4467
pnpm run typecheck      # tsc --noEmit
pnpm run test:app       # Vitest unit & UI tests
pnpm run build          # Managed-web renderer build (dist/renderer)
pnpm run build:web      # Standalone web build (dist-web)
pnpm run sync           # nimi-app sync
pnpm run check          # nimi-app check
pnpm run pack           # nimi-app pack
```

## License & Attribution

Copyright (c) 2023-present Twenty.com, PBC and contributors.
Nimi adaptation contributors.
Licensed under the GNU Affero General Public License v3.0. See [LICENSE](./LICENSE).
