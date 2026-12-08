@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js가 설치되어 있지 않습니다. https://nodejs.org 에서 설치해 주세요.
  pause
  exit /b 1
)
echo 슬로프메이트 서버를 시작합니다.
echo 브라우저에서 http://localhost:3000 을 열어 주세요.
echo 이 창을 닫으면 서버도 종료됩니다.
node server.js
echo 서버가 종료되었습니다.
pause
