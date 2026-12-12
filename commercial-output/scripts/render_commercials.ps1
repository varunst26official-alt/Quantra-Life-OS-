$ErrorActionPreference = "Continue"
$root = "c:\Users\Admin\Downloads\quantra-standalone"
$out = "$root\commercial-output"
$gfx = "$out\gfx"
$clips = "$out\clips"
$tmp = "$out\.tmp_render"
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
$ffmpeg = "C:\Program Files\BlueStacks_nxt\ffmpeg.exe"

$clipNames = @(
  "clip_01_intro_overview",
  "clip_02_finance",
  "clip_03_wellness",
  "clip_04_operations",
  "clip_05_ai_backup"
)

# 1. Export feature-wise standalone MP4 clips & measure exact durations
$durations = @()
foreach ($name in $clipNames) {
  $inWebm = "$clips\$name.webm"
  $outMp4 = "$clips\$name.mp4"
  & $ffmpeg -y -i $inWebm -vf "scale=824:1784:flags=lanczos" -c:v libopenh264 -b:v 2200k -pix_fmt yuv420p -r 30 $outMp4 2>$null
  $info = (& $ffmpeg -i $outMp4 2>&1 | Out-String)
  if ($info -match "Duration:\s+(\d+):(\d+):(\d+\.\d+)") {
    $sec = [int]$matches[1]*3600 + [int]$matches[2]*60 + [double]$matches[3]
    $durations += $sec
    Write-Output "$name -> ${sec}s"
  } else {
    $durations += 15.0
  }
}

# 2. Render Intro & Outro cards (6s each) for 16:9 and 9:16
& $ffmpeg -y -loop 1 -i "$gfx\intro_16x9.png" -t 6 -vf "scale=1920:1080,fade=t=in:st=0:d=0.6,fade=t=out:st=5.4:d=0.6" -c:v libopenh264 -b:v 3000k -pix_fmt yuv420p -r 30 "$tmp\s0_16x9.mp4" 2>$null
& $ffmpeg -y -loop 1 -i "$gfx\outro_16x9.png" -t 6 -vf "scale=1920:1080,fade=t=in:st=0:d=0.6,fade=t=out:st=5.3:d=0.7" -c:v libopenh264 -b:v 3000k -pix_fmt yuv420p -r 30 "$tmp\s6_16x9.mp4" 2>$null

& $ffmpeg -y -loop 1 -i "$gfx\intro_9x16.png" -t 6 -vf "scale=1080:1920,fade=t=in:st=0:d=0.6,fade=t=out:st=5.4:d=0.6" -c:v libopenh264 -b:v 3000k -pix_fmt yuv420p -r 30 "$tmp\s0_9x16.mp4" 2>$null
& $ffmpeg -y -loop 1 -i "$gfx\outro_9x16.png" -t 6 -vf "scale=1080:1920,fade=t=in:st=0:d=0.6,fade=t=out:st=5.3:d=0.7" -c:v libopenh264 -b:v 3000k -pix_fmt yuv420p -r 30 "$tmp\s6_9x16.mp4" 2>$null

# 3. Composite each feature clip inside the smartphone bezel for 16:9 & 9:16
for ($i = 0; $i -lt 5; $i++) {
  $idx = $i + 1
  $id = "0$idx"
  $clipMp4 = "$clips\$($clipNames[$i]).mp4"
  $d = $durations[$i]
  $fadeOutStart = [Math]::Max(0.5, $d - 0.4)

  # 16:9 (phone scaled 412x892 inside bezel 452x932, positioned at x=190, y=74)
  $fc16 = "[1:v]scale=412:892:flags=lanczos[scr];[0:v][scr]overlay=210:94:shortest=1[v1];[v1][2:v]overlay=190:74:shortest=1,fade=t=in:st=0:d=0.4,fade=t=out:st=${fadeOutStart}:d=0.4[vout]"
  & $ffmpeg -y -loop 1 -i "$gfx\bg_16x9_$id.png" -i $clipMp4 -loop 1 -i "$gfx\phone_bezel.png" -filter_complex $fc16 -map "[vout]" -t $d -c:v libopenh264 -b:v 3500k -pix_fmt yuv420p -r 30 "$tmp\s${idx}_16x9.mp4" 2>$null

  # 9:16 (phone scaled 577x1249 inside bezel 633x1305, centered at x=223, y=275)
  $fc9 = "[1:v]scale=577:1249:flags=lanczos[scr];[2:v]scale=633:1305:flags=lanczos[bez];[0:v][scr]overlay=251:303:shortest=1[v1];[v1][bez]overlay=223:275:shortest=1,fade=t=in:st=0:d=0.4,fade=t=out:st=${fadeOutStart}:d=0.4[vout]"
  & $ffmpeg -y -loop 1 -i "$gfx\bg_9x16_$id.png" -i $clipMp4 -loop 1 -i "$gfx\phone_bezel.png" -filter_complex $fc9 -map "[vout]" -t $d -c:v libopenh264 -b:v 3500k -pix_fmt yuv420p -r 30 "$tmp\s${idx}_9x16.mp4" 2>$null
  Write-Output "Composited Scene $idx (16:9 & 9:16)"
}

# 4. Concat video tracks
$list16 = (0..6 | ForEach-Object { "file '$tmp\s${_}_16x9.mp4'" }) -join "`n"
$list9  = (0..6 | ForEach-Object { "file '$tmp\s${_}_9x16.mp4'" }) -join "`n"
[System.IO.File]::WriteAllText("$tmp\list16.txt", $list16)
[System.IO.File]::WriteAllText("$tmp\list9.txt", $list9)

& $ffmpeg -y -f concat -safe 0 -i "$tmp\list16.txt" -c copy "$tmp\video_16x9_silent.mp4" 2>$null
& $ffmpeg -y -f concat -safe 0 -i "$tmp\list9.txt"  -c copy "$tmp\video_9x16_silent.mp4" 2>$null

# 5. Compute exact scene start timestamps for voiceover & coverage report
$t0 = 0.0
$t1 = 6.0
$t2 = $t1 + $durations[0]
$t3 = $t2 + $durations[1]
$t4 = $t3 + $durations[2]
$t5 = $t4 + $durations[3]
$t6 = $t5 + $durations[4]
$totalDur = $t6 + 6.0
Write-Output ("TIMESTAMPS: S0=0, S1={0:N2}, S2={1:N2}, S3={2:N2}, S4={3:N2}, S5={4:N2}, S6={5:N2}, TOTAL={6:N2}" -f $t1,$t2,$t3,$t4,$t5,$t6,$totalDur)

# 6. Synthesize Voiceover (Microsoft Zira Desktop) + Ambient Music Bed
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.SelectVoice("Microsoft Zira Desktop")
$synth.Rate = 0
$synth.Volume = 100

$narration = @(
  @{ idx=0; delay=[int](($t0 + 0.4)*1000); text="Introducing Quantra Standalone. Your entire life, organized in one private intelligent workspace." },
  @{ idx=1; delay=[int](($t1 + 0.4)*1000); text="Start on your device or private Google Drive, and view your goals, tasks, net worth, and interactive cash flow intelligence at a glance." },
  @{ idx=2; delay=[int](($t2 + 0.4)*1000); text="Master your finances across every workspace: cash flow overview, bank and U P I statement imports, calendar ledger, stock holdings, debts and insurance vault, and inflation-adjusted goals." },
  @{ idx=3; delay=[int](($t3 + 0.4)*1000); text="Build healthier habits in Wellness with body metrics, custom workouts, eighteen two-frame anatomical form guides, a built-in rest timer, and localized daily nutrition." },
  @{ idx=4; delay=[int](($t4 + 0.4)*1000); text="Bring everyday plans together across Productivity tasks and routines, Learning and Career milestones, and your Life Administration document vault." },
  @{ idx=5; delay=[int](($t5 + 0.4)*1000); text="Ask Quantrix Copilot offline anytime, and control your own encrypted backups and Google Drive sync with zero central server." },
  @{ idx=6; delay=[int](($t6 + 0.3)*1000); text="Quantra Standalone. Your life. Your goals. One O S. Track, plan, and progress." }
)

$vInputs = @(); $vFilters = @(); $vMix = @()
foreach ($n in $narration) {
  $wav = "$tmp\voice_$($n.idx).wav"
  $synth.SetOutputToWaveFile($wav)
  $synth.Speak($n.text)
  $synth.SetOutputToNull()
  $vInputs += "-i"; $vInputs += $wav
  $i0 = $n.idx
  $vFilters += "[$i0]aresample=48000,adelay=$($n.delay)|$($n.delay)[v$i0]"
  $vMix += "[v$i0]"
}
$synth.Dispose()

$vFilterStr = ($vFilters -join ";") + ";" + ($vMix -join "") + "amix=inputs=7:normalize=0,highpass=f=85,lowpass=f=7500,equalizer=f=220:width_type=h:width=150:g=2.5,equalizer=f=3000:width_type=h:width=1500:g=2.0,acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=5dB,loudnorm=I=-13:TP=-1.0:LRA=6[vout]"
& $ffmpeg -y @vInputs -filter_complex $vFilterStr -map "[vout]" -ar 48000 -ac 2 "$tmp\voice_master.wav" 2>$null

# Generate warm ambient synth pad music bed (gentle chord swell, low-passed, -22 dB under voice)
$musicExpr = "0.25*sin(2*PI*130.81*t)+0.20*sin(2*PI*196.00*t)+0.20*sin(2*PI*246.94*t)+0.18*sin(2*PI*329.63*t)+0.15*sin(2*PI*293.66*t)*(0.5+0.5*sin(2*PI*0.12*t))"
& $ffmpeg -y -f lavfi -i "aevalsrc=${musicExpr}:s=48000:d=${totalDur}" -af "lowpass=f=850,afade=t=in:st=0:d=2.5,afade=t=out:st=$([Math]::Max(1,$totalDur-3)):d=3,volume=0.14" "$tmp\music_bed.wav" 2>$null

# Mix voice + music
& $ffmpeg -y -i "$tmp\voice_master.wav" -i "$tmp\music_bed.wav" -filter_complex "[0:a][1:a]amix=inputs=2:duration=first:weights=1 0.35[aout]" -map "[aout]" -ar 48000 -ac 2 "$tmp\final_audio.wav" 2>$null

# 7. Mux final 16:9 and 9:16 commercials
& $ffmpeg -y -i "$tmp\video_16x9_silent.mp4" -i "$tmp\final_audio.wav" -c:v copy -c:a aac -b:a 192k -shortest "$out\quantra-commercial-16x9.mp4" 2>$null
& $ffmpeg -y -i "$tmp\video_9x16_silent.mp4" -i "$tmp\final_audio.wav" -c:v copy -c:a aac -b:a 192k -shortest "$out\quantra-commercial-9x16.mp4" 2>$null

$artDir = "C:\Users\Admin\.gemini\antigravity\brain\9282e259-53be-4163-b3c8-d35c4935b146"
Copy-Item "$out\quantra-commercial-16x9.mp4" "$artDir\quantra-commercial-16x9.mp4" -Force
Copy-Item "$out\quantra-commercial-9x16.mp4" "$artDir\quantra-commercial-9x16.mp4" -Force

Get-Item "$out\quantra-commercial-16x9.mp4", "$out\quantra-commercial-9x16.mp4" | Select-Object Name, Length