# TraXall Tools

## Live portal

The public portal is available at https://traxallnetherlands.github.io/traxall-tools/.
Its tool cards link to the published GitHub Pages sites listed in `src/App.jsx`.

## Access

The tools portal is currently public and does not use Supabase authentication or user accounts. Each linked tool may have its own access requirements.

## Restore the tool repositories

The tool repositories have a `backup/pre-traxall-update-20261208` branch.
To restore their published `main` branches to the state before this update, run
this from the portal repository after cloning it:

```powershell
# Optional safe preview:
powershell -ExecutionPolicy Bypass -File .\restore-repositories.ps1 -WhatIf

# Restore and publish the reverted versions:
powershell -ExecutionPolicy Bypass -File .\restore-repositories.ps1
```

The script checks every repository before making changes and pushes a revert
commit to each `main`. It stops if it finds uncommitted changes or unexpected
commits. If a tool repository is missing locally, it clones the backup first.

## Development

```sh
npm install
npm run dev
npm run lint
npm run build
```
