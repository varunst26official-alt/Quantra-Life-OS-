@echo off
setlocal
cd /d "%~dp0"

echo Checking local Ollama service...
powershell -NoProfile -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  echo Starting Ollama in the background...
  start "" /B ollama serve >nul 2>&1
  timeout /t 2 /nobreak >nul
)

set LOCAL_CHAT_PORT=3100
if "%LOCAL_CHAT_WORKSPACE%"=="" set LOCAL_CHAT_WORKSPACE=%CD%

echo Starting Quantrix at http://127.0.0.1:%LOCAL_CHAT_PORT%
start "" http://127.0.0.1:%LOCAL_CHAT_PORT%
node scripts\local-ai-chat.mjs
