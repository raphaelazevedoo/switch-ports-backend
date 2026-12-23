$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
Set-Location $PSScriptRoot
$gh=Join-Path $PSScriptRoot '../../work/gh/bin/gh.exe'
if (!(Test-Path $gh)) { $gh='gh' }
$owner=& $gh api user --jq .login
$repo="$owner/switch-ports-backend"
if (!(git remote)) {
  & $gh repo create $repo --public --source . --remote origin --description 'Switch Ports | Scheduled Switch 1 release metadata'
}
if ((git remote get-url origin).TrimEnd('/') -notin @("https://github.com/$repo.git","https://github.com/$repo")) {throw 'Unexpected remote'}
$helper='!"'+$gh.Replace('\','/')+'" auth git-credential'
git -c credential.helper= -c "credential.helper=$helper" push -u origin main
$pages=& $gh api "repos/$repo" --jq .has_pages
if ($pages -eq "false") { & $gh api -X POST "repos/$repo/pages" -f build_type=workflow }
elseif ((& $gh api "repos/$repo/pages" --jq .build_type) -ne "workflow") { & $gh api -X PUT "repos/$repo/pages" -f build_type=workflow }
& $gh workflow run catalog.yml --repo $repo --ref main
Start-Sleep -Seconds 6
$id=& $gh run list --repo $repo --workflow catalog.yml --limit 1 --json databaseId --jq '.[0].databaseId'
& $gh run watch $id --repo $repo --exit-status
$url="https://$owner.github.io/switch-ports-backend/releases.json"
$result=Invoke-RestMethod $url
if ($result.schema -ne 1 -or $result.report.total -ne 163) {throw 'Invalid public feed'}
$result.report
$url

