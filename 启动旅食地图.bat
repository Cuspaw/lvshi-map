@echo off
chcp 65001 >nul
cd /d "%~dp0"

if exist "C:\Program Files\nodejs\node.exe" (
  set "PATH=C:\Program Files\nodejs;%PATH%"
)

where node >nul 2>nul
if errorlevel 1 (
  echo [提示] 未检测到 Node.js，请先安装 Node.js LTS 后再双击启动。
  pause
  exit /b 1
)

echo ==================================================
echo   正在启动「旅食地图」...
echo   浏览器稍后会自动打开（如未打开请访问 http://localhost:5173）
echo   使用期间请保持本窗口开启；用完直接关闭窗口即可。
echo ==================================================
echo.

call npm.cmd run dev -- --open
pause
