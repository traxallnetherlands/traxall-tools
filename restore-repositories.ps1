[CmdletBinding(SupportsShouldProcess = $true)]
param()

$ErrorActionPreference = 'Stop'

$owner = 'traxallnetherlands'
$backupBranch = 'backup/pre-traxall-update-20261208'
$repositoryNames = @(
    'aantallenvoorfacturen',
    'btw-correctie',
    'contractwijziging-matrixcontrole',
    'factuurcontrole',
    'handleidingen',
    'inhoudingen',
    'kostenrapportagev0.1',
    'mutatierapportage',
    'rapportages',
    'rdw-datacheck',
    'traxalltools',
    'update-kilometerstanden',
    'vloot-analyse-intern'
)

$repositoriesPath = Join-Path $PSScriptRoot 'repositories'
if (-not (Test-Path -LiteralPath $repositoriesPath)) {
    New-Item -ItemType Directory -Path $repositoriesPath | Out-Null
}

$restorePlan = @()
foreach ($name in $repositoryNames) {
    $path = Join-Path $repositoriesPath $name
    if (-not (Test-Path -LiteralPath (Join-Path $path '.git'))) {
        if (Test-Path -LiteralPath $path) {
            throw "Cannot clone $name because the target folder already exists and is not a Git repository."
        }

        git clone --branch $backupBranch --single-branch "https://github.com/$owner/$name.git" $path
        if ($LASTEXITCODE -ne 0) {
            throw "Could not clone the backup for $name."
        }
        git -C $path fetch origin "+refs/heads/main:refs/remotes/origin/main" "+refs/heads/${backupBranch}:refs/remotes/origin/${backupBranch}"
        if ($LASTEXITCODE -ne 0) {
            throw "Could not fetch current and backup branches for $name."
        }
        git -C $path switch --create main --track origin/main
        if ($LASTEXITCODE -ne 0) {
            throw "Could not prepare main for $name."
        }
    } else {
        $branch = (git -C $path branch --show-current).Trim()
        if ($branch -ne 'main') {
            throw "$name is on branch '$branch', not main. Switch it to main before running the restore."
        }

        $status = git -C $path status --porcelain --untracked-files=all
        if ($status) {
            throw "$name has uncommitted changes. Commit or save them before running the restore."
        }

        git -C $path fetch origin "+refs/heads/main:refs/remotes/origin/main" "+refs/heads/${backupBranch}:refs/remotes/origin/${backupBranch}"
        if ($LASTEXITCODE -ne 0) {
            throw "Could not fetch current and backup branches for $name."
        }
    }

    $head = (git -C $path rev-parse HEAD).Trim()
    $remoteMain = (git -C $path rev-parse origin/main).Trim()
    if ($head -ne $remoteMain) {
        throw "$name has local commits or is behind origin/main. Update it to match origin/main before restoring."
    }

    $backupRef = "origin/$backupBranch"
    git -C $path merge-base --is-ancestor $backupRef origin/main
    if ($LASTEXITCODE -ne 0) {
        throw "The backup branch is not an ancestor of origin/main in $name."
    }

    git -C $path diff --quiet $backupRef origin/main
    $sameContentAsBackup = ($LASTEXITCODE -eq 0)
    if (-not $sameContentAsBackup) {
        $commitsAfterBackup = [int](git -C $path rev-list --count "$backupRef..origin/main")
        if ($commitsAfterBackup -ne 1) {
            throw "$name has unexpected changes after its backup; no repositories have been restored yet."
        }
    }

    $restorePlan += [pscustomobject]@{
        Name = $name
        Path = $path
        AlreadyRestored = $sameContentAsBackup
    }
}

foreach ($item in $restorePlan) {
    if ($item.AlreadyRestored) {
        Write-Output "$($item.Name): already matches the backup; skipped."
        continue
    }

    if ($PSCmdlet.ShouldProcess($item.Name, 'Revert and push main to the backup state')) {
        git -C $item.Path revert --no-edit "origin/$backupBranch..origin/main"
        if ($LASTEXITCODE -ne 0) {
            throw "Could not create the restore commit for $($item.Name)."
        }
        git -C $item.Path push origin main
        if ($LASTEXITCODE -ne 0) {
            throw "The restore commit for $($item.Name) is local but could not be pushed."
        }
        Write-Output "$($item.Name): restored and pushed."
    } else {
        Write-Output "$($item.Name): restore planned."
    }
}
