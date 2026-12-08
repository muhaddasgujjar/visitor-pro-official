# VisitorPro design package

Open this folder in VS Code (File > Open Folder).

| Path | What it is |
| --- | --- |
| CLAUDE.md | Master prompt and milestone prompts. Claude Code reads this file automatically |
| docs/PRD.md | Product requirements: use cases, data model, security, tech stack, roadmap |
| docs/prompts-backend-web.md | Prompts for the backend and the Phase 2 web dashboard |
| tokens/tokens.json | Colors, font, radii, organization-type colors |
| reference-screens/ | Screenshots of the designed screens (admin and staff) |
| design/canvas/ | Source of the Claude Design canvas (Main.dc.html is the whole mobile prototype) |
| mobile/ | The mobile app (Expo, React Native) |
| backend/ | The API and worker (NestJS, PostgreSQL, Redis); see backend/README.md |
| web/ | The web console for admins and staff (Next.js, Phase 2); see web/README.md |

Notes
- The .dc.html files are Claude Design canvas sources. They run inside Claude Design, not in a plain browser. Use them as the reference for layout, copy and flows; the live prototype is https://claude.ai/artifact/ErgdfDgbbrP6UHAHQ88785
- Main.dc.html holds the data-driven playbooks for the eight organization types (search for TYPES) and the screen logic. Reuse those scenario lists in the app.

Start: open a terminal in this folder, run `claude`, and say: "Start Milestone 1."
