# Drop 7 audio clips (clip_00.wav .. clip_06.wav or .mp3) into commercial-output/voiceover/
# and run this script to master + mux them into the 16:9 and 9:16 commercials.
$ErrorActionPreference = "Continue"
$root = "c:\Users\Admin\Downloads\quantra-standalone"
$out = "$root\commercial-output"
$tmp = "$out\.tmp_compose"
$voDir = "$out\voiceover"
$ffmpeg = "C:\Program Files\BlueStacks_nxt\ffmpeg.exe"

if (-not (Test-Path $voDir)) {
  New-Item -ItemType Directory -Path $voDir -Force | Out-Null
  Write-Output "Created $voDir. Place clip_00.wav..clip_06.wav (or .mp3) here and re-run."
  exit 0
}

$delays = @(400, 12900, 35400, 63400, 79400, 94900, 106300)
$vInputs = @(); $vFilters = @(); $vMix = @()

for ($i = 0; $i -lt 7; $i++) {
  $file = Get-ChildItem "$voDir\clip_0$i.*" | Select-Object -First 1
  if (-not $file) { throw "Missing $voDir\clip_0$i.wav (or .mp3)" }
  $vInputs += "-i"; $vInputs += $file.FullName
  $d = $delays[$i]
  $vFilters += "[$i]aresample=48000,adelay=${d}|${d}[v$i]"
  $vMix += "[v$i]"
}

$vFilterStr = ($vFilters -join ";") + ";" + ($vMix -join "") + "amix=inputs=7:normalize=0,highpass=f=85,equalizer=f=3000:width_type=h:width=1500:g=2.0,acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=4dB,loudnorm=I=-13:TP=-1.0:LRA=6[vout]"
& $ffmpeg -y @vInputs -filter_complex $vFilterStr -map "[vout]" -ar 48000 -ac 2 "$tmp\voice_custom_master.wav"

$bgmSrc = if (Test-Path "C:\Windows\Temp\user_bgm.wav") { "C:\Windows\Temp\user_bgm.wav" } else { "$tmp\music_bed_v2.wav" }
& $ffmpeg -y -i "$tmp\voice_custom_master.wav" -i $bgmSrc -filter_complex "[0:a]volume=1.0[a0];[1:a]atrim=0:115,afade=t=in:st=0:d=2.0,afade=t=out:st=111.5:d=3.5,volume=0.13[a1];[a0][a1]amix=inputs=2:duration=first[aout]" -map "[aout]" -ar 48000 -ac 2 "$tmp\final_custom_audio.wav"

& $ffmpeg -y -i "$tmp\composed_16x9.webm" -i "$tmp\final_custom_audio.wav" -c:v libopenh264 -b:v 3500k -pix_fmt yuv420p -c:a aac -b:a 192k -shortest "$out\quantra-commercial-16x9.mp4"
& $ffmpeg -y -i "$tmp\composed_9x16.webm" -i "$tmp\final_custom_audio.wav" -c:v libopenh264 -b:v 3500k -pix_fmt yuv420p -c:a aac -b:a 192k -shortest "$out\quantra-commercial-9x16.mp4"
Write-Output "Updated quantra-commercial-16x9.mp4 and quantra-commercial-9x16.mp4 with custom voiceover!"