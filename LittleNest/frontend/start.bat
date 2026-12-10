@echo off
rem LittleNest - double-click to run on Windows
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies, this only happens once...
  call npm install
)
start "" http://localhost:5173
call npm run dev
