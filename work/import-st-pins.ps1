param([string]$Archive=(Join-Path $PSScriptRoot '.asset-tools/cache/st-pin-full.zip'))
$ErrorActionPreference='Stop'
$archiveFile=[IO.Compression.ZipFile]::OpenRead((Get-Item -LiteralPath $Archive).FullName)
try{
    $result=[Collections.Generic.List[object]]::new()
    $pinRegex=[regex]::new('<Pin\b[^>]*\bName="([^"]+)"[^>]*\bPosition="([^"]+)"[^>]*>')
    foreach($entry in $archiveFile.Entries){
        if ($entry.FullName -notmatch '/mcu/STM32[^/]+\.xml$' -and $entry.Name -ne 'LICENSE'){continue}
        $reader=[IO.StreamReader]::new($entry.Open())
        try{$body=$reader.ReadToEnd()}finally{$reader.Dispose()}
        if($entry.Name -eq 'LICENSE') {
            [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'project-results/ST-LICENSE.txt'),$body,[Text.UTF8Encoding]::new($false));continue
        }
        $chip=[IO.Path]::GetFileNameWithoutExtension($entry.Name)
        $pkg=[regex]::Match($body,'<Mcu\b[^>]*\bPackage="([^"]+)"').Groups[1].Value
        $family=[regex]::Match($body,'<Mcu\b[^>]*\bFamily="([^"]+)"').Groups[1].Value
        $pins=[Collections.Generic.List[string]]::new()
        foreach($pin in $pinRegex.Matches($body)){
            $pins.Add($pin.Groups[2].Value+'='+[Net.WebUtility]::HtmlDecode($pin.Groups[1].Value))
        }
        if ($pins.Count -ne [regex]::Matches($body,'<Pin\b').Count -or !$pins.Count){throw "Incomplete pins for $chip"}
        $result.Add(@($chip,$family,$pkg,($pins -join '|')))
    }
    $result | ConvertTo-Json -Depth 4 -Compress | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'stm32-pins.json') -Encoding utf8NoBOM
    $result.Count
}finally{$archiveFile.Dispose()}
