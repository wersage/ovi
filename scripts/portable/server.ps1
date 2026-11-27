# Tiny local web server for the exported site (Windows PowerShell, nothing to install).
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$types = @{
  '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8';
  '.json'='application/json; charset=utf-8'; '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg';
  '.webp'='image/webp'; '.svg'='image/svg+xml'; '.ico'='image/x-icon'; '.woff2'='font/woff2'; '.woff'='font/woff';
  '.txt'='text/plain; charset=utf-8'; '.mp4'='video/mp4'; '.webm'='video/webm'
}

$listener = $null
foreach ($port in 8080..8100) {
  $try = New-Object System.Net.HttpListener
  $try.Prefixes.Add("http://localhost:$port/")
  try { $try.Start(); $listener = $try; break } catch { $try.Close() }
}
if (-not $listener) { Write-Host 'Could not open a port (8080-8100).'; exit 1 }

$url = "http://localhost:$port/"
Write-Host "Site is running: $url"
Write-Host 'Keep this window open while you look at the site. Close it to stop.'
Start-Process $url

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
    if ($path -match '^admin(/|$)') { $path = '' }
    if ($path -eq 'api/projects') { $path = 'api/projects.json' }
    elseif ($path -match '^api/projects/[^/.]+$') { $path = "$path.json" }
    $file = $null
    if ($path -ne '' -and $path -notmatch '\.\.') {
      $candidate = Join-Path $root ($path -replace '/', '\')
      if (Test-Path -LiteralPath $candidate -PathType Leaf) { $file = $candidate }
    }
    if (-not $file) { $file = Join-Path $root 'index.html' }
    $bytes = [IO.File]::ReadAllBytes($file)
    $type = $types[[IO.Path]::GetExtension($file).ToLower()]
    if (-not $type) { $type = 'application/octet-stream' }
    $ctx.Response.ContentType = $type
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  } catch {
    $ctx.Response.StatusCode = 500
  } finally {
    $ctx.Response.Close()
  }
}
