param([string]$Manifest='official-docs.json',[int]$Workers=3)
$ErrorActionPreference='Stop'
$urls=Get-Content -LiteralPath (Join-Path $PSScriptRoot $Manifest) -Raw|ConvertFrom-Json -AsHashtable
$dir=Join-Path $PSScriptRoot 'cache/official'
New-Item -ItemType Directory -Force -Path $dir|Out-Null
$urls.Keys|ForEach-Object -Parallel {
 $k=$_;$u=($using:urls)[$k]
 if($k -notmatch '^[A-Za-z0-9_-]+$' -or $u -notmatch '^https://'){throw "Check manifest entry $k"}
 $p=Join-Path ($using:dir) ($k+'.download')
 $pdf=Join-Path ($using:dir) ($k+'.pdf')
 if((Test-Path -LiteralPath $pdf) -or (Test-Path -LiteralPath (Join-Path ($using:dir) ($k+'.html')))){return}
 try{
 $r=Invoke-WebRequest -Uri $u -OutFile $p -PassThru -ConnectionTimeoutSeconds 14 -OperationTimeoutSeconds 95 -ErrorAction Stop
 $bytes=[IO.File]::ReadAllBytes($p)
 $start=[Text.Encoding]::ASCII.GetString($bytes,0,[Math]::Min(12,$bytes.Length))
 if($start.StartsWith('%PDF') -and [Text.Encoding]::ASCII.GetString($bytes,[Math]::Max(0,$bytes.Length-2048),[Math]::Min(2048,$bytes.Length)).Contains('%%EOF')){$ext='.pdf'}
 elseif($r.Headers.'Content-Type' -match 'html'){$ext='.html'}else{throw 'Unexpected format'}
 Move-Item -LiteralPath $p -Destination (Join-Path ($using:dir) ($k+$ext))
 Write-Output "$k $($bytes.Length) $ext"
 }catch{Write-Output "$k $($_.Exception.Message.Substring(0,[Math]::Min(64,$_.Exception.Message.Length)))"}
} -ThrottleLimit $Workers
