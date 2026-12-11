#requires -Version 7.0
<#
.SYNOPSIS
  Déploie l'app dans un environnement isolé (dev, staging, prod) avec Docker Compose.

.DESCRIPTION
  Chaque environnement est un projet Compose distinct (<app>-dev, <app>-staging, <app>-prod) : conteneurs,
  réseaux et volumes séparés. Une erreur en dev ne peut pas toucher les données de prod.

  On promeut des images, pas du code : « build » construit <app>:<version> une seule fois depuis un commit,
  staging lance cette image, puis prod lance exactement la même.

  Versions (fichier VERSION à la racine, recopié dans package.json s'il existe) :
    - en dev, la version est toujours un SNAPSHOT : 3.0.1-SNAPSHOT ;
    - « staging -Build » publie la release : VERSION passe à 3.0.1, commit « Release 3.0.1 », tag v3.0.1,
      image <app>:v3.0.1 ; puis la dev passe aussitôt à la version suivante (-Bump patch|minor|major,
      par défaut patch : 3.0.2-SNAPSHOT), commit « Version de dev 3.0.2-SNAPSHOT » ;
    - la prod reçoit exactement l'image v3.0.1 validée en staging.
  Sans fichier VERSION, la version de l'image est celle de « git describe ».

  Fichiers lus : deploy/app.psd1 (nom de l'app), deploy/compose*.yaml, deploy/.env.<env> (secrets, non versionnés).
  État écrit dans .deploy/ (versions déployées, historique ; non versionné).
  Copie identique dans chaque app ; modèle : _dashboard/infra/templates/deploy.ps1.

.EXAMPLE
  ./deploy.ps1 dev                     # code monté, rechargement à chaud : http://<app>.dev.localhost
.EXAMPLE
  ./deploy.ps1 staging -Build          # publie la release (3.0.1-SNAPSHOT → v3.0.1), dev → 3.0.2-SNAPSHOT, lance staging
.EXAMPLE
  ./deploy.ps1 staging -Build -Bump minor   # idem, mais la dev passe à 3.1.0-SNAPSHOT
.EXAMPLE
  ./deploy.ps1 version                 # affiche la version de dev ; avec -Bump minor|major : 3.0.2-SNAPSHOT → 3.1.0-SNAPSHOT
.EXAMPLE
  ./deploy.ps1 prod -Promote           # met en prod la version validée en staging (confirmation demandée)
.EXAMPLE
  ./deploy.ps1 prod -Version v1.4.0    # retour à une version déjà passée par staging
.EXAMPLE
  ./deploy.ps1 staging -Down           # arrête l'environnement (les données restent)
.EXAMPLE
  ./deploy.ps1 backup                  # sauvegarde immédiate des données de prod
.EXAMPLE
  ./deploy.ps1 sync-staging            # copie les données de prod vers staging
.EXAMPLE
  ./deploy.ps1 status
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0, Mandatory)]
  [ValidateSet('dev', 'staging', 'prod', 'build', 'backup', 'sync-staging', 'status', 'logs', 'version')]
  [string]$Command,
  [string]$Version,                 # staging/prod : version (tag d'image) à lancer ; build : tag à donner
  [switch]$Build,                   # staging : construire l'image du commit courant avant de la lancer
  [switch]$Promote,                 # prod : lancer la version actuellement en staging
  [switch]$Down,                    # arrêter l'environnement (sans supprimer les volumes)
  [switch]$Yes,                     # ne pas demander de confirmation (dashboard, scripts)
  [switch]$AllowDirty,              # build : accepter des modifications non commitées (version suffixée -dirty, pas de release)
  [ValidateSet('patch', 'minor', 'major')]
  [string]$Bump,                    # build : version de dev suivante (défaut patch) ; version : saut de version du SNAPSHOT
  [ValidateSet('dev', 'staging', 'prod')]
  [string]$Env = 'prod'             # logs : environnement
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
# Sortie en UTF-8 (journal du dashboard) et lecture de la sortie de docker/git en UTF-8
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$OutputEncoding = [Text.UTF8Encoding]::new($false)
Set-Location $PSScriptRoot

$cfg = Import-PowerShellDataFile (Join-Path $PSScriptRoot 'deploy/app.psd1')
$App = $cfg.App
$State = Join-Path $PSScriptRoot '.deploy'
New-Item -ItemType Directory -Force $State | Out-Null

function Step([string]$m) { Write-Host "==> $m" -ForegroundColor Cyan }
function Fail([string]$m) { Write-Host "ERREUR : $m" -ForegroundColor Red; exit 1 }
function Invoke-Docker {
  & docker @args | Out-Host
  if ($LASTEXITCODE) { Fail "docker $($args -join ' ') a échoué (code $LASTEXITCODE)" }
}
function Test-Image([string]$tag) { docker image inspect $tag *> $null; return -not $LASTEXITCODE }
function Get-StateValue([string]$name) {
  $f = Join-Path $State $name
  if (Test-Path $f) { (Get-Content $f -Raw).Trim() } else { $null }
}
function Set-StateValue([string]$name, [string]$value) { Set-Content (Join-Path $State $name) $value -NoNewline }
function Add-History([string]$envName, [string]$v) {
  Add-Content (Join-Path $State "$envName.history") "$(Get-Date -Format s) $v"
}
function Get-History([string]$envName) {
  $f = Join-Path $State "$envName.history"
  if (Test-Path $f) { Get-Content $f | ForEach-Object { ($_ -split ' ', 2)[1] } } else { @() }
}
function Confirm-Action([string]$question) {
  if ($Yes) { return }
  $ans = Read-Host "$question`nTape le nom de l'app ($App) pour confirmer"
  if ($ans -ne $App) { Fail 'annulé' }
}

# Arguments Compose d'un environnement : projet isolé + base commune + surcharges + fichier .env
function Get-ComposeArgs([string]$e) {
  @('compose', '-p', "$App-$e", '-f', 'deploy/compose.yaml', '-f', "deploy/compose.$e.yaml", '--env-file', "deploy/.env.$e")
}

function Initialize-EnvFile([string]$e) {
  $f = "deploy/.env.$e"
  if (Test-Path $f) { return }
  $example = "deploy/.env.$e.example"
  if (-not (Test-Path $example)) { Fail "$f introuvable (et pas de $example)" }
  Copy-Item $example $f
  Write-Warning "$f créé à partir de $example : renseigne ses secrets (différents pour chaque environnement)."
}

function Initialize-Proxy {
  docker network inspect proxy *> $null
  if ($LASTEXITCODE) { Step 'création du réseau Docker « proxy »'; Invoke-Docker network create proxy }
  $running = docker ps -q --filter 'label=com.docker.compose.project=proxy' --filter 'status=running'
  if (-not $running) {
    Write-Warning ("Le reverse proxy Traefik ne tourne pas : les adresses *.localhost ne répondront pas. " +
      "Démarre l'app « proxy » du dashboard, ou : docker compose -f <code>\_dashboard\infra\proxy\compose.yaml up -d")
  }
}

function Get-EnvValue([string]$e, [string]$key) {
  $f = "deploy/.env.$e"
  if (-not (Test-Path $f)) { return $null }
  $line = Get-Content $f | Where-Object { $_ -match "^\s*$key\s*=" } | Select-Object -Last 1
  if ($line) { ($line -split '=', 2)[1].Trim().Trim('"') } else { $null }
}

function Show-Url([string]$e) {
  $h = Get-EnvValue $e 'APP_HOST'
  if ($h) { Write-Host "    http://$h" -ForegroundColor Green }
}

# ---------- versions (SNAPSHOT en dev, release à la construction) ----------
$VersionFile = Join-Path $PSScriptRoot 'VERSION'
$DevCommitPrefix = 'Version de dev '     # repéré par le dashboard : ces commits ne changent que la version
function Get-DevVersion { if (Test-Path $VersionFile) { (Get-Content $VersionFile -Raw).Trim() } else { $null } }
function Get-ReleaseOf([string]$v) { $v -replace '-SNAPSHOT$', '' }
function Get-NextVersion([string]$v, [string]$level) {
  if ((Get-ReleaseOf $v) -notmatch '^(\d+)\.(\d+)\.(\d+)$') { Fail "version « $v » invalide : attendu X.Y.Z ou X.Y.Z-SNAPSHOT" }
  $maj = [int]$Matches[1]; $min = [int]$Matches[2]; $pat = [int]$Matches[3]   # (les variables PowerShell ignorent la casse)
  switch ($level) { 'major' { "$($maj + 1).0.0" } 'minor' { "$maj.$($min + 1).0" } default { "$maj.$min.$($pat + 1)" } }
}
# Écrit VERSION (et la version de package.json s'il existe, sans reformater le fichier), puis commite ces fichiers seuls
function Set-ProjectVersion([string]$v, [string]$message) {
  Set-Content $VersionFile $v -NoNewline
  $files = @('VERSION')
  $pkg = Join-Path $PSScriptRoot 'package.json'
  if (Test-Path $pkg) {
    $txt = [IO.File]::ReadAllText($pkg)
    $re = [regex]'("version"\s*:\s*")[^"]*(")'
    if ($re.IsMatch($txt)) { [IO.File]::WriteAllText($pkg, $re.Replace($txt, "`${1}$v`${2}", 1), [Text.UTF8Encoding]::new($false)); $files += 'package.json' }
  }
  git add -- @files | Out-Host
  git commit -q -m $message -- @files | Out-Host
  if ($LASTEXITCODE) { Fail "git commit « $message » a échoué" }
}
function Show-Version {
  $v = Get-DevVersion
  if (-not $v) { Fail "pas de fichier VERSION : crée-le avec la version de dev, par ex. 1.0.1-SNAPSHOT" }
  if ($Bump) {
    if ((git status --porcelain -- VERSION package.json)) { Fail 'VERSION ou package.json a des modifications non commitées' }
    $next = "$(Get-NextVersion $v $Bump)-SNAPSHOT"
    Set-ProjectVersion $next "$DevCommitPrefix$next"
    Step "version de dev : $v → $next"
  } else { Write-Host $v }
}

# ---------- build ----------
function Build-Image {
  $dirty = git status --porcelain
  if ($dirty -and -not $AllowDirty) {
    Fail ("des modifications ne sont pas commitées : une image doit correspondre exactement à un commit. " +
      "Commite-les, ou relance avec -AllowDirty (la version sera suffixée -dirty).")
  }
  $devVersion = Get-DevVersion
  $release = $null
  if ($devVersion -and -not $Version -and -not $dirty) {
    # Release : 3.0.1-SNAPSHOT → commit « Release 3.0.1 » + tag v3.0.1 ; la dev passe ensuite au SNAPSHOT suivant
    if ($devVersion -notmatch '-SNAPSHOT$') { Fail "VERSION vaut $devVersion : la dev doit être en -SNAPSHOT (ex. « ./deploy.ps1 version -Bump patch »)" }
    $release = Get-ReleaseOf $devVersion
    [void](Get-NextVersion $release 'patch')   # valide le format
    git rev-parse -q --verify "refs/tags/v$release" *> $null
    if (-not $LASTEXITCODE) { Fail "le tag v$release existe déjà : cette version est publiée. Passe la dev à la suivante (« ./deploy.ps1 version -Bump patch »)" }
    Step "release $release (depuis $devVersion)"
    Set-ProjectVersion $release "Release $release"
    git tag -a "v$release" -m "Release $release" | Out-Host
    if ($LASTEXITCODE) { git reset -q --hard HEAD~1; Fail "impossible de créer le tag v$release" }
  }
  $v = if ($Version) { $Version } elseif ($release) { "v$release" } elseif ($devVersion) { $devVersion } else { (git describe --tags --always).Trim() }
  if ($dirty -and $v -notmatch '-dirty$') { $v = "$v-dirty" }
  $v = ($v -replace '[^A-Za-z0-9_.-]', '-')
  if ($v.Length -gt 120) { $v = $v.Substring(0, 120) }
  $tag = "${App}:$v"
  if ((Test-Image $tag) -and -not $dirty) {
    Step "image $tag déjà construite pour ce commit"
  } else {
    Step "construction de l'image $tag"
    $rev = (git rev-parse HEAD).Trim()
    $buildArgs = @('--build-arg', "APP_VERSION=$v")
    if ($cfg.BuildArgs) { foreach ($k in $cfg.BuildArgs.Keys) { $buildArgs += @('--build-arg', "$k=$($cfg.BuildArgs[$k])") } }
    & docker build -f $cfg.Dockerfile -t $tag `
      --label "org.opencontainers.image.version=$v" --label "org.opencontainers.image.revision=$rev" `
      @buildArgs $cfg.Context | Out-Host
    $code = $LASTEXITCODE
    if ($code) {
      if ($release) {
        # Construction ratée : on annule la release (le tag et le commit viennent d'être créés, l'arbre était propre)
        Write-Warning "construction ratée : annulation de la release $release (tag et commit supprimés)"
        git tag -d "v$release" | Out-Host
        git reset -q --hard HEAD~1
      }
      Fail "docker build a échoué (code $code)"
    }
  }
  Set-StateValue 'last-build' $v
  if ($release) {
    $next = "$(Get-NextVersion $release ($Bump ? $Bump : 'patch'))-SNAPSHOT"
    Set-ProjectVersion $next "$DevCommitPrefix$next"
    Step "release v$release publiée (tag local) ; la dev passe à $next"
    Write-Host "    pour la publier sur le dépôt distant : git push --follow-tags" -ForegroundColor DarkGray
  }
  return $v
}

# ---------- sauvegardes ----------
function Invoke-Backup {
  if (-not (Test-Path 'deploy/.env.prod')) { Fail 'deploy/.env.prod introuvable : la prod n''a jamais été configurée' }
  if (-not $cfg.Backup) { Step "rien à sauvegarder : $App ne garde pas de données"; return }
  $env:APP_VERSION = (Get-StateValue 'prod.version') ?? 'none'
  Step "sauvegarde des données de prod"
  Invoke-Docker @(Get-ComposeArgs 'prod') run --rm --no-deps backup once
}

# ---------- environnements ----------
function Start-Env([string]$e, [string]$v) {
  Initialize-EnvFile $e
  Initialize-Proxy
  $env:APP_VERSION = $v ?? 'dev'
  $a = Get-ComposeArgs $e
  if ($e -eq 'dev') {
    Step "démarrage de $App en dev (image construite depuis le code local, sources montées)"
    Invoke-Docker @a up -d --build --remove-orphans
  } else {
    if (-not (Test-Image "${App}:$v")) { Fail "l'image ${App}:$v n'existe pas : construis-la avec « ./deploy.ps1 build » ou « staging -Build »" }
    Step "démarrage de ${App}:$v en $e"
    & docker @a up -d --no-build --remove-orphans --wait --wait-timeout 240 | Out-Host
    if ($LASTEXITCODE) { return $false }
  }
  Show-Url $e
  return $true
}

function Stop-Env([string]$e) {
  if (-not (Test-Path "deploy/.env.$e")) { Step "$e n'a jamais été démarré"; return }
  $env:APP_VERSION = (Get-StateValue "$e.version") ?? 'none'
  Step "arrêt de $App-$e (les données sont conservées)"
  Invoke-Docker @(Get-ComposeArgs $e) down --remove-orphans
}

function Deploy-Staging {
  $v = if ($Build) { Build-Image }
       elseif ($Version) { $Version }
       else { (Get-StateValue 'staging.version') ?? (Get-StateValue 'last-build') }
  if (-not $v) { Fail 'aucune image construite : lance « ./deploy.ps1 staging -Build »' }
  if (-not (Start-Env 'staging' $v)) { Fail "staging ne démarre pas correctement avec $v (voir « ./deploy.ps1 logs -Env staging »)" }
  if ((Get-StateValue 'staging.version') -ne $v) { Add-History 'staging' $v }
  Set-StateValue 'staging.version' $v
  Step "staging = $v. Une fois validée : ./deploy.ps1 prod -Promote"
}

function Deploy-Prod {
  $current = Get-StateValue 'prod.version'
  $v = if ($Promote) { Get-StateValue 'staging.version' }
       elseif ($Version) { $Version }
       else { $current ?? (Get-StateValue 'staging.version') }
  if (-not $v) { Fail 'rien à mettre en prod : déploie d''abord une version en staging (« ./deploy.ps1 staging -Build »)' }
  # Garde-fou : seules les versions passées par staging peuvent aller en prod
  if ($v -notin @(Get-History 'staging')) { Fail "la version $v n'est jamais passée par staging : déploie-la d'abord en staging" }
  if ($v -match '-dirty$') { Fail "la version $v contient des modifications non commitées : elle ne peut pas aller en prod" }
  if ($v -ne $current) {
    Confirm-Action "Mettre $App $v en PRODUCTION (actuellement : $($current ?? 'rien')) ?"
    $running = docker ps -q --filter "label=com.docker.compose.project=$App-prod" --filter 'status=running'
    if ($running -and $cfg.Backup) { Invoke-Backup }
  }
  if (Start-Env 'prod' $v) {
    if ($v -ne $current) { Add-History 'prod' $v }
    Set-StateValue 'prod.version' $v
    Step "prod = $v"
    return
  }
  # Échec : retour automatique à la version précédente
  if ($current -and $current -ne $v) {
    Write-Warning "la prod ne démarre pas avec $v : retour à $current"
    if (Start-Env 'prod' $current) { Fail "déploiement de $v annulé, la prod tourne de nouveau en $current" }
  }
  Fail "la prod ne démarre pas avec $v (voir « ./deploy.ps1 logs -Env prod »)"
}

function Sync-Staging {
  if (-not $cfg.SyncData) { Step "rien à copier : $App ne garde pas de données"; return }
  Confirm-Action "Remplacer les données de STAGING par une copie de celles de la prod ?"
  $wasRunning = docker ps -q --filter "label=com.docker.compose.project=$App-staging" --filter 'status=running'
  if ($wasRunning) { Stop-Env 'staging' }
  foreach ($d in $cfg.SyncData) {
    $to = "$App-staging_$($d.Name)"
    $from = if ($d.ProdPath) { (Resolve-Path (Join-Path 'deploy' $d.ProdPath)).Path } else { "$App-prod_$($d.Name)" }
    if (-not $d.ProdPath) { docker volume inspect $from *> $null; if ($LASTEXITCODE) { Write-Warning "volume $from absent : ignoré"; continue } }
    docker volume inspect $to *> $null
    if ($LASTEXITCODE) { Invoke-Docker volume create --label "com.docker.compose.project=$App-staging" --label "com.docker.compose.volume=$($d.Name)" $to }
    Step "copie $from → $to"
    Invoke-Docker run --rm -v "${from}:/from:ro" -v "${to}:/to" alpine:3.20 sh -c 'find /to -mindepth 1 -delete && cp -a /from/. /to/'
  }
  if (Test-Path 'deploy/anonymize.sh') {
    Step 'anonymisation des données copiées (deploy/anonymize.sh)'
    $mounts = $cfg.SyncData | ForEach-Object { @('-v', "$App-staging_$($_.Name):/data/$($_.Name)") }
    Invoke-Docker run --rm @mounts -v "$((Resolve-Path 'deploy/anonymize.sh').Path):/anonymize.sh:ro" alpine:3.20 sh /anonymize.sh
  }
  if ($wasRunning) { Deploy-Staging } else { Step 'copie terminée : démarre staging pour l''utiliser' }
}

function Show-Status {
  foreach ($e in 'dev', 'staging', 'prod') {
    $v = if ($e -eq 'dev') { (Get-DevVersion) ?? 'code local' } else { (Get-StateValue "$e.version") ?? '—' }
    $c = docker ps -a --filter "label=com.docker.compose.project=$App-$e" --format '{{.Label "com.docker.compose.service"}}: {{.Status}}'
    Write-Host ("{0,-8} version {1}" -f $e, $v) -ForegroundColor Cyan
    if ($c) { $c | ForEach-Object { Write-Host "         $_" } } else { Write-Host '         arrêté' }
  }
  $lb = Get-StateValue 'last-build'
  if ($lb) { Write-Host "dernière image construite : ${App}:$lb" }
}

switch ($Command) {
  'build' { [void](Build-Image) }
  'version' { Show-Version }
  'dev' { if ($Down) { Stop-Env 'dev' } elseif (-not (Start-Env 'dev' $null)) { Fail 'dev ne démarre pas' } }
  'staging' { if ($Down) { Stop-Env 'staging' } else { Deploy-Staging } }
  'prod' { if ($Down) { Confirm-Action "Arrêter la PRODUCTION de $App ?"; Stop-Env 'prod' } else { Deploy-Prod } }
  'backup' { Invoke-Backup }
  'sync-staging' { Sync-Staging }
  'status' { Show-Status }
  'logs' {
    $env:APP_VERSION = (Get-StateValue "$Env.version") ?? 'dev'
    Invoke-Docker @(Get-ComposeArgs $Env) logs --tail 200 --no-color
  }
}
