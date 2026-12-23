$env:PATH = "C:\Users\navaneetha\AppData\Roaming\fnm\node-versions\v24.24.0\installation;C:\Program Files\PostgreSQL\18\bin;$env:PATH"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

# Start local PostgreSQL 18 dev cluster (port 5439) if not already running
$pgdata = Join-Path $root ".pgdata"
if (Test-Path $pgdata) {
  pg_ctl.exe -D $pgdata status *> $null
  if ($LASTEXITCODE -ne 0) {
    pg_ctl.exe -D $pgdata -o "-p 5439 -h 127.0.0.1" -l (Join-Path $root ".pg.log") start
    Start-Sleep -Seconds 2
  }
}

Write-Host "Starting RUVIAN CRM at http://localhost:3000 ..." -ForegroundColor Cyan
Write-Host "See prisma/seed.ts for local development seed accounts." -ForegroundColor Green
npm.cmd run start
