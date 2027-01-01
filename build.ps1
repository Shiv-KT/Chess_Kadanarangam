# Builds and signs Kadanarangam.apk without Gradle.
# Needs a JDK, Android build-tools and platform unpacked under $Tools (see README.md).
param([string]$Tools = "$env:USERPROFILE\android-build", [int]$Code = 1, [ValidatePattern('^[0-9.]+$')][string]$Version = '1.0')
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$jdk = (Get-ChildItem "$Tools\jdk" -Directory | Select-Object -First 1).FullName
$bt = (Get-ChildItem "$Tools\build-tools" -Directory | Select-Object -First 1).FullName
$jar = (Get-ChildItem "$Tools\platform" -Directory | Select-Object -First 1).FullName + '\android.jar'
$java = "$jdk\bin\java.exe"
$w = "$Tools\work"
function Step([string]$name, [scriptblock]$run) { Write-Host $name; & $run; if ($LASTEXITCODE) { throw "$name failed with exit code $LASTEXITCODE" } }

if (Test-Path $w) { Remove-Item $w -Recurse -Force -Confirm:$false }
New-Item -ItemType Directory -Force "$w\assets", "$w\gen", "$w\classes", "$w\dex", "$root\signing", "$root\dist" | Out-Null
# The game shows its version and release date (the day of the build) from this file.
$day = (Get-Date).ToString('yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
[IO.File]::WriteAllText("$root\www\js\version.js", "// Written by build.ps1. Do not change it by hand.`nvar RELEASE = { version: '$Version', date: '$day' };`n")
Copy-Item "$root\www" "$w\assets\www" -Recurse
Copy-Item "$root\android\*" $w -Recurse

# The signing key is made once. Keep the signing folder: updates must use the same key.
$ks = "$root\signing\kadanarangam.p12"; $pw = "$root\signing\password.txt"
if (-not (Test-Path $ks)) {
  $chars = [char[]]'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  Set-Content $pw (-join (1..28 | ForEach-Object { $chars[[Security.Cryptography.RandomNumberGenerator]::GetInt32($chars.Length)] })) -NoNewline
  Step 'Making the signing key' { & "$jdk\bin\keytool.exe" -genkeypair -keystore $ks -storetype PKCS12 -storepass:file $pw -alias game -keyalg RSA -keysize 3072 -validity 12000 -dname 'CN=Kadanarangam' 2>&1 | Out-Null }
}
Step 'Resources' { & "$bt\aapt2.exe" compile --dir "$w\res" -o "$w\res.zip" }
Step 'Manifest' { & "$bt\aapt2.exe" link -o "$w\base.apk" -I $jar --manifest "$w\AndroidManifest.xml" --java "$w\gen" --min-sdk-version 24 --target-sdk-version 35 --version-code $Code --version-name $Version "$w\res.zip" }
$src = Get-ChildItem "$w\java", "$w\gen" -Recurse -Filter *.java | ForEach-Object FullName
Step 'Java' { & "$jdk\bin\javac.exe" -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath $jar -d "$w\classes" $src }
$cls = Get-ChildItem "$w\classes" -Recurse -Filter *.class | ForEach-Object FullName
Step 'Dex' { & $java -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 24 --lib $jar --output "$w\dex" $cls }
# Not aapt2 -A: on Windows it stores names like www\index.html, which Android cannot open.
Step 'Package' { & "$jdk\bin\jar.exe" -uMf "$w\base.apk" -C "$w\dex" classes.dex -C $w assets }
Step 'Align' { & "$bt\zipalign.exe" -f -p 4 "$w\base.apk" "$w\aligned.apk" }
$out = "$root\dist\Kadanarangam.apk"
Step 'Sign' { & $java -jar "$bt\lib\apksigner.jar" sign --ks $ks --ks-type PKCS12 --ks-pass "file:$pw" --ks-key-alias game --out $out "$w\aligned.apk" }
Step 'Verify' { & $java -jar "$bt\lib\apksigner.jar" verify --verbose $out }
# The APK must hold exactly the files in www, byte for byte.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($out)
try {
  $names = @($zip.Entries | Where-Object { $_.FullName -like 'assets*' -and $_.Name } | ForEach-Object FullName)
  $want = @(Get-ChildItem "$root\www" -Recurse -File)
  foreach ($f in $want) {
    $n = 'assets/www/' + $f.FullName.Substring("$root\www\".Length).Replace('\', '/')
    $e = $zip.GetEntry($n); if (-not $e) { throw "Missing from the APK: $n" }
    $s = $e.Open(); try { $h = (Get-FileHash -InputStream $s).Hash } finally { $s.Dispose() }
    if ($h -ne (Get-FileHash $f.FullName).Hash) { throw "Differs in the APK: $n" }
  }
  if ($names.Count -ne $want.Count) { throw "APK holds $($names.Count) assets, expected $($want.Count)" }
  Write-Host "Contents match www ($($want.Count) files)"
} finally { $zip.Dispose() }
Remove-Item "$out.idsig" -ErrorAction SilentlyContinue
Get-Item $out | Select-Object FullName, Length, LastWriteTime | Format-List
