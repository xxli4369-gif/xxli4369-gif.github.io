[CmdletBinding()]
param(
    [switch]$ConfigureDeepSeek,
    [switch]$Lan,
    [switch]$ShareLan
)

$ErrorActionPreference = 'Stop'
$settingsDirectory = Join-Path $env:LOCALAPPDATA 'ElectronicsWorkbench'
$settingsFile = Join-Path $settingsDirectory 'deepseek.json'

if ($ConfigureDeepSeek) {
    $secret = Read-Host 'DeepSeek API key' -AsSecureString
    if (-not $secret.Length) { throw 'DeepSeek API key is empty.' }
    try {
        $modelList = Invoke-RestMethod -Uri 'https://api.deepseek.com/models' -Authentication Bearer -Token $secret -TimeoutSec 20
    } catch {
        $status = [int]$_.Exception.Response.StatusCode
        if ($status) { throw "DeepSeek model list returned HTTP $status." }
        throw 'Could not contact the DeepSeek model endpoint.'
    }
    $available = @($modelList.data.id)
    $model = @('deepseek-v4-flash','deepseek-chat','deepseek-v4-pro','deepseek-reasoner') |
        Where-Object { $_ -in $available } | Select-Object -First 1
    if (-not $model) { throw 'No supported DeepSeek chat model is available to this key.' }

    New-Item -Path $settingsDirectory -ItemType Directory -Force | Out-Null
    @{
        protectedKey = ConvertFrom-SecureString -SecureString $secret
        model = $model
    } | ConvertTo-Json | Set-Content -LiteralPath $settingsFile -Encoding utf8
    Write-Host "DeepSeek model confirmed: $model"
}

if (($ConfigureDeepSeek -or -not $env:DEEPSEEK_API_KEY) -and (Test-Path -LiteralPath $settingsFile)) {
    $settings = Get-Content -LiteralPath $settingsFile -Raw | ConvertFrom-Json
    $secret = ConvertTo-SecureString $settings.protectedKey
    $env:DEEPSEEK_API_KEY = ConvertFrom-SecureString -SecureString $secret -AsPlainText
    if ($ConfigureDeepSeek -or -not $env:DEEPSEEK_MODEL) { $env:DEEPSEEK_MODEL = $settings.model }
}

$env:WORKBENCH_ASSISTANT_LOCAL_ONLY = '1'
if ($Lan -and $ShareLan) { throw 'Select either -Lan or -ShareLan.' }
if ($Lan) { $env:WORKBENCH_HOST = '0.0.0.0' }
if ($ShareLan) {
    $env:WORKBENCH_HOST = '127.0.0.1'
    $env:WORKBENCH_SHARE_LAN = '1'
}
node (Join-Path $PSScriptRoot 'server.mjs')
exit $LASTEXITCODE
