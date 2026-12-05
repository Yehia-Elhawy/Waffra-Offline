@echo off
title Wafra (Offline Edition) - Local Server
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo.
  echo [ERROR] Node.js is not installed or not in PATH.
  echo Please install Node.js LTS from https://nodejs.org/ once, then run this file again.
  echo.
  pause
  exit /b 1
)

echo.
echo Starting Wafra Offline Server on http://localhost:3000 ...
echo Keep this window open while using Wafra. Press Ctrl+C to stop.
echo.

REM Open the browser automatically after a short 1-second delay
start "" cmd /c "ping 127.0.0.1 -n 2 >nul && start http://localhost:3000"

node "%~dp0server.cjs"
if %errorlevel% neq 0 (
  echo.
  echo [ERROR] Wafra server stopped unexpectedly (exit code %errorlevel%).
  pause
)
