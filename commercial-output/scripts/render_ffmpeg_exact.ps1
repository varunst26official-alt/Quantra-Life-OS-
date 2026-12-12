$ErrorActionPreference = "Continue"
Add-Type -AssemblyName System.Drawing
$root = "c:\Users\Admin\Downloads\quantra-standalone"
$out = "$root\commercial-output"
$gfx = "$out\gfx"
$clips = "$out\clips"
$voDir = "$out\voiceover"
$tmp = "$out\.tmp_exact"
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
$ffmpeg = "C:\Program Files\BlueStacks_nxt\ffmpeg.exe"

function Save-RawBgra([string]$pngPath, [string]$rawPath) {
  $bmp = New-Object System.Drawing.Bitmap($pngPath)
  $rect = New-Object System.Drawing.Rectangle(0, 0, $bmp.Width, $bmp.Height)
  $data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $bmp.Height)
  [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $bmp.UnlockBits($data)
  $bmp.Dispose()
  [System.IO.File]::WriteAllBytes($rawPath, $bytes)
}

# Build clean bezel-backed 16:9 and 9:16 background frames as raw BGRA
# 16:9 phone cutout at (190, 120) size 472x840; 9:16 phone cutout at (202, 320) size 675x1200
$navy1 = [System.Drawing.Color]::FromArgb(255, 11, 29, 53)
$navy2 = [System.Drawing.Color]::FromArgb(255, 23, 54, 93)
$gold  = [System.Drawing.Color]::FromArgb(255, 226, 192, 125)
$ivory = [System.Drawing.Color]::FromArgb(255, 251, 250, 246)
$muted = [System.Drawing.Color]::FromArgb(255, 203, 213, 225)
$bezelCol = [System.Drawing.Color]::FromArgb(255, 20, 26, 38)

function Draw-PhoneFrame($g, $x, $y, $w, $h) {
  $pad = 14
  $r = 36
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $fx = $x - $pad; $fy = $y - $pad; $fw = $w + 2*$pad; $fh = $h + 2*$pad
  $p.AddArc($fx, $fy, $r*2, $r*2, 180, 90)
  $p.AddArc($fx+$fw-$r*2, $fy, $r*2, $r*2, 270, 90)
  $p.AddArc($fx+$fw-$r*2, $fy+$fh-$r*2, $r*2, $r*2, 0, 90)
  $p.AddArc($fx, $fy+$fh-$r*2, $r*2, $r*2, 90, 90)
  $p.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush($bezelCol)), $p)
  $g.DrawPath((New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(150, 226, 192, 125), 3.0)), $p)
  $p.Dispose()
}

function Draw-LogoBadge($g, $img, $x, $y, $size) {
  $pad = 4
  $r = 18
  $bx = $x - $pad; $by = $y - $pad; $bw = $size + 2*$pad; $bh = $size + 2*$pad
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.AddArc($bx, $by, $r*2, $r*2, 180, 90)
  $p.AddArc($bx+$bw-$r*2, $by, $r*2, $r*2, 270, 90)
  $p.AddArc($bx+$bw-$r*2, $by+$bh-$r*2, $r*2, $r*2, 0, 90)
  $p.AddArc($bx, $by+$bh-$r*2, $r*2, $r*2, 90, 90)
  $p.CloseFigure()
  # Subtle dark-navy + ivory backing so the icon separates cleanly from the background
  $g.FillPath((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 13, 33, 60))), $p)
  $g.FillPath((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(28, 251, 250, 246))), $p)
  $g.DrawImage($img, $x, $y, $size, $size)
  $g.DrawPath((New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(235, 226, 192, 125), 2.5)), $p)
  $p.Dispose()
}

$logoImg = [System.Drawing.Image]::FromFile("$root\public\quantra-icon-512.png")

function Make-BgRaw($w, $h, $rawOut, [scriptblock]$fn) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $rect = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $navy2, $navy1, 35.0)
  $g.FillRectangle($bg, $rect)
  $bg.Dispose()
  & $fn $g $w $h
  $data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $h)
  [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $bmp.UnlockBits($data)
  $g.Dispose(); $bmp.Dispose()
  [System.IO.File]::WriteAllBytes($rawOut, $bytes)
}

# Convert Intro & Outro PNGs to raw BGRA
Save-RawBgra "$gfx\intro_16x9.png" "$tmp\intro_16x9.bgra"
Save-RawBgra "$gfx\outro_16x9.png" "$tmp\outro_16x9.bgra"
Save-RawBgra "$gfx\intro_9x16.png" "$tmp\intro_9x16.bgra"
Save-RawBgra "$gfx\outro_9x16.png" "$tmp\outro_9x16.bgra"

$scenes = @(
  @{ id="01"; clip="clip_01_intro_overview.webm"; dur=14.5; pts=1.112; badge="01 · PRIVATE COMMAND CENTRE"; title="Life Overview &`nCash Flow Clarity"; desc="Start on-device or in Google Drive — see goals, tasks, net worth, and interactive analytics at a glance." },
  @{ id="02"; clip="clip_02_finance.webm";        dur=16.0; pts=0.541; badge="02 · COMPLETE FINANCE WORKSPACE"; title="Money, Statements,`nHoldings & Vault"; desc="Check monthly surplus, import bank & UPI statements, track holdings, debts, insurance, and goals." },
  @{ id="03"; clip="clip_03_wellness.webm";       dur=14.4; pts=0.909; badge="03 · FITNESS, WORKOUTS & DIET"; title="Anatomical Guides,`nLogger & Nutrition"; desc="Follow custom workouts, 18 two-frame anatomical form guides, rest timer, and daily meal plans." },
  @{ id="04"; clip="clip_04_operations.webm";     dur=12.5; pts=1.085; badge="04 · OPERATIONS & LIFE ADMIN"; title="Tasks, Career Skills`n& Life Admin Vault"; desc="Organize daily priorities, habit streaks, learning milestones, renewals, and important documents." },
  @{ id="05"; clip="clip_05_ai_backup.webm";      dur=7.5;  pts=0.750; badge="05 · OFFLINE AI & PRIVATE SYNC"; title="Quantrix Copilot &`nEncrypted Backups"; desc="Ask Quantrix offline anytime and export one-tap AES-256 encrypted backups whenever you need." }
)

foreach ($sc in $scenes) {
  Make-BgRaw 1920 1080 "$tmp\bg16_$($sc.id).bgra" { param($g,$w,$h)
    Draw-PhoneFrame $g 190 120 472 840
    Draw-LogoBadge $g $logoImg 790 150 76
    $g.DrawString("QUANTRA", (New-Object System.Drawing.Font("Segoe UI", 24, [System.Drawing.FontStyle]::Bold)), (New-Object System.Drawing.SolidBrush($ivory)), 884, 168)
    $g.DrawString($sc.badge, (New-Object System.Drawing.Font("Segoe UI", 17, [System.Drawing.FontStyle]::Bold)), (New-Object System.Drawing.SolidBrush($gold)), 790, 285)
    $g.DrawString($sc.title, (New-Object System.Drawing.Font("Segoe UI", 50, [System.Drawing.FontStyle]::Bold)), (New-Object System.Drawing.SolidBrush($ivory)), 790, 340)
    $g.DrawLine((New-Object System.Drawing.Pen($gold, 4.0)), 790, 540, 920, 540)
    $g.DrawString($sc.desc, (New-Object System.Drawing.Font("Segoe UI", 24, [System.Drawing.FontStyle]::Regular)), (New-Object System.Drawing.SolidBrush($muted)), (New-Object System.Drawing.RectangleF(790, 570, 980, 220)))
  }
  Make-BgRaw 1080 1920 "$tmp\bg9_$($sc.id).bgra" { param($g,$w,$h)
    Draw-PhoneFrame $g 202 320 675 1200
    $sf = New-Object System.Drawing.StringFormat; $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $g.DrawString($sc.badge, (New-Object System.Drawing.Font("Segoe UI", 19, [System.Drawing.FontStyle]::Bold)), (New-Object System.Drawing.SolidBrush($gold)), 540, 80, $sf)
    $g.DrawString(($sc.title -replace "`n"," "), (New-Object System.Drawing.Font("Segoe UI", 36, [System.Drawing.FontStyle]::Bold)), (New-Object System.Drawing.SolidBrush($ivory)), 540, 130, $sf)
    $g.DrawString($sc.desc, (New-Object System.Drawing.Font("Segoe UI", 22, [System.Drawing.FontStyle]::Regular)), (New-Object System.Drawing.SolidBrush($muted)), (New-Object System.Drawing.RectangleF(80, 1620, 920, 180)), $sf)
  }
}
$logoImg.Dispose()

# Render Intro & Outro (12.0s and 8.6s)
& $ffmpeg -y -f rawvideo -pix_fmt bgra -s 1920x1080 -r 30 -i "$tmp\intro_16x9.bgra" -t 12.0 -vf "loop=loop=-1:size=1:start=0,fade=t=in:st=0:d=0.5,fade=t=out:st=11.5:d=0.5" -c:v libopenh264 -b:v 3000k -pix_fmt yuv420p "$tmp\s0_16.mp4" 2>$null
& $ffmpeg -y -f rawvideo -pix_fmt bgra -s 1920x1080 -r 30 -i "$tmp\outro_16x9.bgra" -t 8.6  -vf "loop=loop=-1:size=1:start=0,fade=t=in:st=0:d=0.5,fade=t=out:st=8.0:d=0.6"  -c:v libopenh264 -b:v 3000k -pix_fmt yuv420p "$tmp\s6_16.mp4" 2>$null
& $ffmpeg -y -f rawvideo -pix_fmt bgra -s 1080x1920 -r 30 -i "$tmp\intro_9x16.bgra" -t 12.0 -vf "loop=loop=-1:size=1:start=0,fade=t=in:st=0:d=0.5,fade=t=out:st=11.5:d=0.5" -c:v libopenh264 -b:v 3000k -pix_fmt yuv420p "$tmp\s0_9.mp4" 2>$null
& $ffmpeg -y -f rawvideo -pix_fmt bgra -s 1080x1920 -r 30 -i "$tmp\outro_9x16.bgra" -t 8.6  -vf "loop=loop=-1:size=1:start=0,fade=t=in:st=0:d=0.5,fade=t=out:st=8.0:d=0.6"  -c:v libopenh264 -b:v 3000k -pix_fmt yuv420p "$tmp\s6_9.mp4" 2>$null

# Render Scenes 1..5 with exact full-bleed 720x1280 phone overlay
for ($i = 0; $i -lt 5; $i++) {
  $sc = $scenes[$i]
  $idx = $i + 1
  $clipPath = "$clips\$($sc.clip)"
  $d = $sc.dur
  $fo = [Math]::Max(0.5, $d - 0.35)
  $pts = $sc.pts

  & $ffmpeg -y -f rawvideo -pix_fmt bgra -s 1920x1080 -r 30 -i "$tmp\bg16_$($sc.id).bgra" -i $clipPath `
    -filter_complex "[0:v]loop=loop=-1:size=1:start=0[bg];[1:v]setpts=${pts}*PTS,scale=472:840:force_original_aspect_ratio=increase:flags=lanczos,crop=472:840[scr];[bg][scr]overlay=190:120:shortest=1,fade=t=in:st=0:d=0.35,fade=t=out:st=${fo}:d=0.35[vout]" `
    -map "[vout]" -t $d -c:v libopenh264 -b:v 3500k -pix_fmt yuv420p -r 30 "$tmp\s${idx}_16.mp4" 2>$null

  & $ffmpeg -y -f rawvideo -pix_fmt bgra -s 1080x1920 -r 30 -i "$tmp\bg9_$($sc.id).bgra" -i $clipPath `
    -filter_complex "[0:v]loop=loop=-1:size=1:start=0[bg];[1:v]setpts=${pts}*PTS,scale=675:1200:force_original_aspect_ratio=increase:flags=lanczos,crop=675:1200[scr];[bg][scr]overlay=202:320:shortest=1,fade=t=in:st=0:d=0.35,fade=t=out:st=${fo}:d=0.35[vout]" `
    -map "[vout]" -t $d -c:v libopenh264 -b:v 3500k -pix_fmt yuv420p -r 30 "$tmp\s${idx}_9.mp4" 2>$null
  Write-Output "Rendered full-bleed Scene $idx (${d}s)"
}

# Concat without BOM
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$tmpFwd = $tmp -replace "\\","/"
[System.IO.File]::WriteAllText("$tmp\list16.txt", ((0..6 | ForEach-Object { "file '$tmpFwd/s${_}_16.mp4'" }) -join "`n"), $utf8NoBom)
[System.IO.File]::WriteAllText("$tmp\list9.txt",  ((0..6 | ForEach-Object { "file '$tmpFwd/s${_}_9.mp4'"  }) -join "`n"), $utf8NoBom)

& $ffmpeg -y -f concat -safe 0 -i "$tmp\list16.txt" -c copy "$tmp\vid16.mp4" 2>$null
& $ffmpeg -y -f concat -safe 0 -i "$tmp\list9.txt"  -c copy "$tmp\vid9.mp4" 2>$null

# Tightly packed sequential voiceover delays (zero overlap, zero awkward silence!)
# S0=0(12s), S1=12s(14.5s), S2=26.5s(16s), S3=42.5s(14.4s), S4=56.9s(12.5s), S5=69.4s(7.5s), S6=76.9s(8.6s) => 85.5s total
$delays = @(250, 12250, 26750, 42750, 57150, 69650, 77150)
$vInputs = @(); $vFilters = @(); $vMix = @()
for ($i = 0; $i -lt 7; $i++) {
  $vInputs += "-i"; $vInputs += "$voDir\clip_0$i.wav"
  $d = $delays[$i]
  $vFilters += "[$i]aresample=48000,adelay=${d}|${d}[v$i]"
  $vMix += "[v$i]"
}
$vFilterStr = ($vFilters -join ";") + ";" + ($vMix -join "") + "amix=inputs=7:normalize=0,highpass=f=85,equalizer=f=3000:width_type=h:width=1500:g=2.0,acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=4dB,loudnorm=I=-13:TP=-1.0:LRA=6[vout]"
& $ffmpeg -y @vInputs -filter_complex $vFilterStr -map "[vout]" -ar 48000 -ac 2 "$tmp\voice_tight.wav" 2>$null

$bgmSrc = "C:\Windows\Temp\user_bgm.wav"
& $ffmpeg -y -i "$tmp\voice_tight.wav" -i $bgmSrc -filter_complex "[0:a]volume=1.0[a0];[1:a]atrim=0:86,afade=t=in:st=0:d=1.8,afade=t=out:st=82.5:d=3.5,volume=0.13[a1];[a0][a1]amix=inputs=2:duration=first[aout]" -map "[aout]" -ar 48000 -ac 2 "$tmp\audio_final.wav" 2>$null

& $ffmpeg -y -i "$tmp\vid16.mp4" -i "$tmp\audio_final.wav" -c:v copy -c:a aac -b:a 192k -shortest "$out\quantra-commercial-16x9.mp4" 2>$null
& $ffmpeg -y -i "$tmp\vid9.mp4"  -i "$tmp\audio_final.wav" -c:v copy -c:a aac -b:a 192k -shortest "$out\quantra-commercial-9x16.mp4" 2>$null

$artDir = "C:\Users\Admin\.gemini\antigravity\brain\9282e259-53be-4163-b3c8-d35c4935b146"
Copy-Item "$out\quantra-commercial-16x9.mp4" "$artDir\quantra-commercial-16x9.mp4" -Force
Copy-Item "$out\quantra-commercial-9x16.mp4" "$artDir\quantra-commercial-9x16.mp4" -Force
Get-Item "$out\quantra-commercial-16x9.mp4", "$out\quantra-commercial-9x16.mp4" | Select-Object Name, Length