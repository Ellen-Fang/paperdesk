$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot
python (Join-Path $PSScriptRoot 'serve.py')
