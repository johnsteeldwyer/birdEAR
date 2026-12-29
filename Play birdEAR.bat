@echo off
title birdEAR
cd /d "%~dp0web"
echo birdEAR is running. Keep this window open while you play.
echo Close this window when you are done.
echo.
rem Open Chrome a second later, once the game is ready.
start "" /b cmd /c "ping -n 2 127.0.0.1 >nul & start chrome http://localhost:8000"
py -m http.server 8000 --bind 127.0.0.1
echo.
echo If it says the address is in use, birdEAR is already running in another window.
pause