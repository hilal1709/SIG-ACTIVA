[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$RequestPath,[Parameter(Mandatory=$true)][string]$ResultPath)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$r=Get-Content -LiteralPath $RequestPath -Raw|ConvertFrom-Json
if($r.year -isnot [ValueType] -or $r.period -isnot [ValueType] -or [int]$r.year -ne $r.year -or [int]$r.period -ne $r.period -or $r.year -lt 2000 -or $r.year -gt 2100 -or $r.period -lt 1 -or $r.period -gt 12 -or @($r.scope).Count -lt 1 -or @($r.scope).Count -gt 1000){throw 'Invalid HPP period or scope'}
$config=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'hpp-engine.local.json') -Raw|ConvertFrom-Json
if($config.enginePath -isnot [string] -or $config.enginePath -notmatch '^[A-Za-z]:\\' -or (Split-Path $config.enginePath -Leaf) -cne 'RUN_DASHBOARD_HPP.ps1'){throw 'Set the approved HPP engine path locally'}
$engine=(Resolve-Path -LiteralPath $config.enginePath).Path
if([string]::IsNullOrWhiteSpace($env:SIG_ACTIVA_HPP_SAP_PROFILE)){throw 'Run through the HPP Desktop Agent with the approved SAP profile'}
$profile=Get-Content -LiteralPath $env:SIG_ACTIVA_HPP_SAP_PROFILE -Raw|ConvertFrom-Json
$gate=& (Join-Path $PSScriptRoot 'Ensure-SapSession.ps1') -Connection $profile.connection -System $profile.system -Client $profile.client -SapUser $profile.sapUser -TimeoutSeconds 8
if($gate -ne 'SAP_READY'){throw 'SAP is not ready'}
$dir=Split-Path -Parent $ResultPath
$src=Join-Path $dir ('source-'+[Guid]::NewGuid().ToString('N')+'.json')
function Return-SapAfterHpp {
 $v=Join-Path $PSScriptRoot 'Return-HppSapHome.vbs'
 if(-not (Test-Path -LiteralPath $v -PathType Leaf)){return}
 $si=[Diagnostics.ProcessStartInfo]::new()
 $si.FileName=Join-Path $env:SystemRoot 'System32\cscript.exe'
 $si.UseShellExecute=$false
 $si.CreateNoWindow=$true
 $si.ArgumentList.Add('//nologo');$si.ArgumentList.Add($v)
 $si.Environment['SIG_RETURN_SYSTEM']=[string]$profile.system
 $si.Environment['SIG_RETURN_CLIENT']=[string]$profile.client
 $si.Environment['SIG_RETURN_USER']=[string]$profile.sapUser
 try{$proc=[Diagnostics.Process]::Start($si);try{if(-not $proc.WaitForExit(8000)){$proc.Kill()}}finally{$proc.Dispose()}}catch{}
}

try{& $engine -Bulan ([int]$r.period) -Tahun ([int]$r.year) -StatusOrder Semua -BarisCKM3N 'Ending Inventory' -JsonPath $src *> (Join-Path $dir 'local-sap.log')}finally{Return-SapAfterHpp}
$a=Get-Content -LiteralPath $src -Raw|ConvertFrom-Json
if($a.year -ne $r.year -or $a.period -ne $r.period -or $a.scope -cne '7STAR' -or $a.statusOrder -cne 'Semua' -or $a.priceCategory -cne 'Ending Inventory' -or @($a.rows).Count -lt 1 -or @($a.rows).Count -gt @($r.scope).Count){throw 'Wrong source scope'}
$map=@{}
foreach($x in $a.rows){
 $key="$($x.code)|$($x.plant)"
 if($map.ContainsKey($key) -or $x.currency -cne 'IDR' -or $x.category -cne 'Ending Inventory' -or $x.priceDivisor -notin 1,1000){throw 'Invalid source row'}
 if($x.cogm -cnotmatch '^-?\d{1,26}(\.\d{1,12})?$' -or $x.deliveryQty -cnotmatch '^-?\d{1,26}(\.\d{1,12})?$' -or [decimal]$x.cogm -ne [decimal]$x.price/[decimal]$x.priceDivisor){throw 'Invalid source value'}
 $map[$key]=$x
}
$expected=@{}
foreach($x in $r.scope){
 if(([string]$x.code).Contains('|') -or ([string]$x.plant).Contains('|')){throw 'Invalid scope identity'}
 $key="$($x.code)|$($x.plant)"
 if($expected.ContainsKey($key)){throw 'Duplicate expected scope key'}
 $expected[$key]=$x
}
$optional=@{}
$flag=$r.PSObject.Properties['optionalEmptyScope']
if($flag -and $null -ne $flag.Value){
 foreach($z in @($flag.Value)){
  if(([string]$z.code).Contains('|') -or ([string]$z.plant).Contains('|')){throw 'Invalid optional scope identity'}
  $key="$($z.code)|$($z.plant)"
  if(-not $expected.ContainsKey($key) -or $optional.ContainsKey($key)){throw 'Invalid optional scope key'}
  $optional[$key]=$true
 }
}
foreach($key in $map.Keys){if(-not $expected.ContainsKey($key)){throw 'SAP returned a row outside the approved baseline'}}
$rows=@(foreach($x in $r.scope){
 $key="$($x.code)|$($x.plant)"
 if(-not $map.ContainsKey($key)){
  if(-not $optional.ContainsKey($key)){throw 'A required material/plant is missing from SAP'}
  [ordered]@{code=[string]$x.code;name=[string]$x.name;plant=[string]$x.plant;cogm=$null;deliveryQty=$null}
  continue
 }
 $z=$map[$key]
 if($z.code -cne $x.code -or $z.plant -cne $x.plant -or $z.name -cne $x.name){throw 'Scope differs from approved baseline'}
 [ordered]@{code=[string]$z.code;name=[string]$z.name;plant=[string]$z.plant;cogm=[string]$z.cogm;deliveryQty=[string]$z.deliveryQty}
})
$out=[ordered]@{year=[int]$r.year;period=[int]$r.period;mode='SAP_SCRIPT';rows=$rows}
[IO.File]::WriteAllText($ResultPath,(ConvertTo-Json -InputObject $out -Depth 8),[Text.UTF8Encoding]::new($false))
