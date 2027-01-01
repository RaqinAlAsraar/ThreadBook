@echo off
setlocal
set "TB_DIR=%~dp0"
cd /d "%TB_DIR%"

if not exist "instance" mkdir "instance"

powershell -NoProfile -Command "$d=$env:TB_DIR.TrimEnd('\'); $ws=New-Object -ComObject WScript.Shell; foreach($dest in @($d+'\ThreadBook.lnk', ([Environment]::GetFolderPath('Desktop')+'\ThreadBook.lnk'), ([Environment]::GetFolderPath('Programs')+'\ThreadBook.lnk'))){ try{ $s=$ws.CreateShortcut($dest); $s.TargetPath=$d+'\ThreadBook.bat'; $s.WorkingDirectory=$d; $s.IconLocation=$d+'\static\icon.ico'; $s.WindowStyle=7; $s.Save() }catch{} }" >nul 2>nul

set "PY_CMD="
if exist ".venv\Scripts\pythonw.exe" (
  ".venv\Scripts\python.exe" -c "import flask, flask_sqlalchemy, werkzeug" >nul 2>nul
  if %errorlevel%==0 (
    start "" ".venv\Scripts\pythonw.exe" "%TB_DIR%launcher.py"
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
    start "" pythonw "%TB_DIR%launcher.py"
    exit /b 0
  )
)

echo Starting ThreadBook (checking dependencies)...
%PY_CMD% "%TB_DIR%launcher.py"
if %errorlevel% neq 0 (
  echo.
  echo ThreadBook exited with an error. Check instance\launcher_error.log for details.
  pause
  exit /b 1
)
