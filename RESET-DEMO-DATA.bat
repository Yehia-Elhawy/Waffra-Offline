@echo off
title Wafra (Offline Edition) - Reset Demo Data
cd /d "%~dp0"

echo.
echo ============================================================
echo   WAFRA OFFLINE - RESET DEMO DATABASE
echo ============================================================
echo This will erase all local changes (orders, new users,
echo donations, charities) and restore the fresh demo seed data
echo the next time you start Wafra.
echo.
set /p confirm="Type YES to reset demo data: "
if /i not "%confirm%"=="YES" (
  echo Cancelled. No data was deleted.
  pause
  exit /b 0
)

if exist "data\wafra-db.json" del /f /q "data\wafra-db.json"
if exist "data\uploads" rmdir /s /q "data\uploads"

echo.
echo [OK] Demo database reset! Run START-WAFRA-OFFLINE.bat to start fresh.
echo.
pause
