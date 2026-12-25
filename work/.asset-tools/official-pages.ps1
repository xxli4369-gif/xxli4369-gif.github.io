$ErrorActionPreference='Stop'
$urls=Get-Content (Join-Path $PSScriptRoot 'cache/official-pages.json') -Raw|ConvertFrom-Json -AsHashtable
$dir=Join-Path $PSScriptRoot 'cache'
$urls.Keys|ForEach-Object -Parallel {
 $u=($using:urls)[$_];$k=$_
 try{
  $r=Invoke-WebRequest -Uri $u -ConnectionTimeoutSeconds 10 -OperationTimeoutSeconds 22 -ErrorAction Stop
  if($r.Content -is [string]){
    $docs=@([regex]::Matches($r.Content,'(?i)(?:href=|src=|url=)?["'']([^"''<>]+?\.pdf(?:\?[^"''<>]*)?)["'']')|ForEach-Object {$a=$_.Groups[1].Value; if($a.Length -lt 380){try{[Uri]::new([Uri]$u,$a).AbsoluteUri}catch{}}}|Sort-Object -Unique)
    if($docs.Count -gt 0){
      ConvertTo-Json -InputObject $docs |Set-Content (Join-Path ($using:dir) "refs-$k.json") -Encoding utf8NoBOM
      Write-Output "$k PDFs $($docs.Count)"
    }
  }
 }catch{}
} -ThrottleLimit 6
