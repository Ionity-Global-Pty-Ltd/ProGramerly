# ProGramerly - build the website icon and social-card set
# Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED
# Produces docs/assets/img, docs/assets/icons, docs/assets/og from the official Ionity artwork.
param([string]$Root = (Join-Path $PSScriptRoot '..'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$assets = Join-Path $Root 'docs\assets'
foreach ($d in 'img','icons','og','fonts') { New-Item -ItemType Directory -Force -Path (Join-Path $assets $d) | Out-Null }

# ---- 1. official raster icons (from www.ionity.co.za manifest) -------------
$src192 = Join-Path $assets 'img\ionity-icon-192.png'
if (-not (Test-Path $src192)) { throw "missing $src192 - run the download step first" }
$icon512 = Join-Path $assets 'img\ionity-icon-512.png'
$mask512 = Join-Path $assets 'img\ionity-maskable-512.png'
if (-not (Test-Path $icon512)) {
  $src = [System.Drawing.Image]::FromFile($src192)
  $bmp = New-Object System.Drawing.Bitmap 512, 512
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($src, 0, 0, 512, 512)
  $g.Dispose(); $src.Dispose(); $bmp.Save($icon512, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}
if (-not (Test-Path $mask512)) {
  $src = [System.Drawing.Image]::FromFile($src192)
  $bmp = New-Object System.Drawing.Bitmap 512, 512
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::FromArgb(255, 7, 8, 13))
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  # safe zone: mark sits in the central 66% so platform masks never clip it
  $g.DrawImage($src, 512 * 0.17, 512 * 0.17, 512 * 0.66, 512 * 0.66)
  $g.Dispose(); $src.Dispose(); $bmp.Save($mask512, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}

function Resize-Png([string]$In, [string]$Out, [int]$W, [int]$H) {
  $src = [System.Drawing.Image]::FromFile($In)
  $bmp = New-Object System.Drawing.Bitmap $W, $H
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($src, 0, 0, $W, $H)
  $g.Dispose(); $src.Dispose(); $bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}
$icons = Join-Path $assets 'icons'
Resize-Png $src192 (Join-Path $icons 'favicon-16.png') 16 16
Resize-Png $src192 (Join-Path $icons 'favicon-32.png') 32 32
Resize-Png $src192 (Join-Path $icons 'favicon-48.png') 48 48
Resize-Png $src192 (Join-Path $icons 'icon-120.png') 120 120
Resize-Png $src192 (Join-Path $icons 'icon-152.png') 152 152
Resize-Png $src192 (Join-Path $icons 'icon-167.png') 167 167
Copy-Item (Join-Path $assets 'img\ionity-apple-touch-icon.png') (Join-Path $icons 'apple-touch-icon.png') -Force
Copy-Item $src192 (Join-Path $icons 'icon-192.png') -Force
Copy-Item $icon512 (Join-Path $icons 'icon-512.png') -Force
Copy-Item $mask512 (Join-Path $icons 'icon-maskable-512.png') -Force

# ---- 2. social card 1200x630 (ProGramerly) --------------------------------
$og = Join-Path $assets 'og\programerly-card.png'
$W = 1200; $H = 630
$bmp = New-Object System.Drawing.Bitmap $W, $H
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$rect = New-Object System.Drawing.Rectangle 0, 0, $W, $H
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.Color]::FromArgb(255, 7, 10, 16)), ([System.Drawing.Color]::FromArgb(255, 13, 26, 43)), 35
$g.FillRectangle($bg, $rect)
$glow = New-Object System.Drawing.Drawing2D.GraphicsPath
$glow.AddEllipse(650, -220, 760, 760)
$pth = New-Object System.Drawing.Drawing2D.PathGradientBrush $glow
$pth.CenterColor = [System.Drawing.Color]::FromArgb(110, 0, 190, 240)
$pth.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 0, 190, 240))
$g.FillPath($pth, $glow)
$glow2 = New-Object System.Drawing.Drawing2D.GraphicsPath
$glow2.AddEllipse(-260, 340, 620, 620)
$pth2 = New-Object System.Drawing.Drawing2D.PathGradientBrush $glow2
$pth2.CenterColor = [System.Drawing.Color]::FromArgb(95, 51, 102, 255)
$pth2.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 51, 102, 255))
$g.FillPath($pth2, $glow2)

$logoPath = Join-Path $assets 'ionity-official.png'
if (Test-Path $logoPath) {
  $logo = [System.Drawing.Image]::FromFile($logoPath)
  $lw = 300; $lh = [int]($lw * $logo.Height / $logo.Width)
  $g.DrawImage($logo, 64, 54, $lw, $lh)
  $logo.Dispose()
}
$white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 240, 247, 252))
$cyan = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 0, 212, 255))
$soft = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 158, 180, 198))
$fontBig = New-Object System.Drawing.Font 'Segoe UI', 76, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$fontSub = New-Object System.Drawing.Font 'Segoe UI', 30, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$fontSmall = New-Object System.Drawing.Font 'Segoe UI', 22, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$fontBold = New-Object System.Drawing.Font 'Segoe UI', 24, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$g.DrawString('ProGramerly', $fontBig, $white, 56, 215)
$g.DrawString('One developer toolkit.', $fontSub, $cyan, 62, 322)
$g.DrawString('Git Workbench  ·  Forge  ·  Tasks  ·  Toolbox  ·  Local AI', $fontSmall, $soft, 62, 376)
$g.DrawString('Windows  ·  macOS  ·  Linux', $fontBold, $white, 62, 470)
$g.DrawString('www.ionity.co.za', $fontSmall, $soft, 62, 560)
$g.DrawString('Building Tomorrow, Today.', $fontSmall, $soft, 850, 560)
$g.Dispose(); $bmp.Save($og, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()

Get-ChildItem $icons -File | ForEach-Object { "$($_.Name) $((Get-Item $_.FullName).Length)b" }
"OG $((Get-Item $og).Length)b"
