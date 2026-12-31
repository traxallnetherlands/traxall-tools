# TraXall Tools App

The app brings the tools published in the TraXall Tools portal together in one
workspace. The sidebar switches between the original tool pages, while the
shared file area remains visible above the active tool.

## Shared files and privacy

Choose a file once in the shared file area. The app forwards it to the matching
tool's original file processor when that tool is opened. Uploaded files remain
in the browser session and are not sent to this app's server. Re-select files
after a page reload.

RDW API responses are cached in memory for up to 30 minutes. Registration-date
lookups that use different URL formats are normalized to the same cache entry.
Other RDW requests are reused when their request parameters match.

## Included tools

- RDW Datacheck
- Vloot Analyse Intern
- Factuurcontrole
- Factuurverwerking
- Kostenrapportage
- Inhoudingen
- Mutatierapportage
- Aantallen voor facturen
- BTW-correctie
- Contractwijziging Matrixcontrole
- Update kilometerstanden
- Gereden kilometers
- Handleidingen

The original tool pages are kept under `public/tools/` so their existing
processing and exports can continue to run inside the workspace.

## Development

Opening the VS Code workspace starts the development server and shows its task
terminal. Click the `http://localhost:5173/traxall-tools/` link there to open
the app in VS Code's integrated browser. Vite reloads the page automatically
when you make changes.

```sh
npm ci
npm run dev
npm run lint
npm run build
```

GitHub Pages is deployed automatically from `main` by the workflow in
`.github/workflows/deploy.yml`.
