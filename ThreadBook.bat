@echo off
setlocal
cd /d "%~dp0"

if not exist "instance" mkdir "instance"

if not exist "%~dp0ThreadBook.lnk" (
  powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; foreach($dest in @('%~dp0ThreadBook.lnk', ([Environment]::GetFolderPath('Desktop')+'\ThreadBook.lnk'), ([Environment]::GetFolderPath('Programs')+'\ThreadBook.lnk'))){ try{ $s=$ws.CreateShortcut($dest); $s.TargetPath='%~dp0ThreadBook.bat'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='%~dp0static\icon.ico'; $s.WindowStyle=7; $s.Save() }catch{} }" >nul 2>nul
)

set "PY_CMD="
if exist ".venv\Scripts\pythonw.exe" (
  ".venv\Scripts\python.exe" -c "import flask, flask_sqlalchemy, werkzeug" >nul 2>nul
  if %errorlevel%==0 (
    start "" ".venv\Scripts\pythonw.exe" "%~dp0launcher.py"
    exit /b 0
  )
)

where python >nul 2>nul
if %errorlevel%==0 (
  set "PY_CMD=python"
) else (
  where py >nul 2>nul
  if %errorlevel%==0 (
    set "PY_CMD=py -3"
  )
)

if "%PY_CMD%"=="" (
  echo [ThreadBook Error] Python 3 was not found in PATH.
  echo Please install Python 3 from https://www.python.org/downloads/ and check "Add Python to PATH".
  pause
  exit /b 1
)

%PY_CMD% -c "import flask, flask_sqlalchemy, werkzeug" >nul 2>nul
if %errorlevel%==0 (
  where pythonw >nul 2>nul
  if %errorlevel%==0 (
    start "" pythonw "%~dp0launcher.py"
    exit /b 0
  )
)

echo Starting ThreadBook (checking dependencies)...
%PY_CMD% "%~dp0launcher.py"
if %errorlevel% neq 0 (
  echo.
  echo ThreadBook exited with an error. Check instance\launcher_error.log for details.
  pause
  exit /b 1
)
