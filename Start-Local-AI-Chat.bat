@echo off
start "" /B cmd /c "ollama serve >nul 2>&1"
timeout /t 2 /nobreak >nul
start "" cmd /c "node C:\Users\Admin\.ollama\local-chat\server.mjs"
timeout /t 1 /nobreak >nul
start "" "http://127.0.0.1:3100"
