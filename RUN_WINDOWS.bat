@echo off
cd /d "%~dp0"
title SAKALIS READER WEB v1.6.0 - KHONG DUNG CONG 5500
echo.
echo  SAKALIS READER WEB v1.6.0
echo  CHAY RIENG, KHONG XUNG DOT BAN CU O PORT 5500
echo.
where py >nul 2>nul
if not errorlevel 1 (
  py -3 run_local.py
) else (
  python run_local.py
)
if errorlevel 1 (
  echo Khong chay duoc: can cai Python 3.
  pause
)
