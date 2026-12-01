@echo off
chcp 65001 >nul
setlocal EnableExtensions
title MR2 DX Copiloto - Ponte Local

set "PY_CMD="
set "PY_ARGS="

where py >nul 2>nul
if %errorlevel%==0 (
    py -3 -c "import sys; assert sys.version_info >= (3, 8)" >nul 2>nul
    if %errorlevel%==0 (
        set "PY_CMD=py"
        set "PY_ARGS=-3"
    )
)

if not defined PY_CMD (
    where python >nul 2>nul
    if %errorlevel%==0 (
        python -c "import sys; assert sys.version_info >= (3, 8)" >nul 2>nul
        if %errorlevel%==0 (
            set "PY_CMD=python"
        )
    )
)

if not defined PY_CMD (
    where python3 >nul 2>nul
    if %errorlevel%==0 (
        python3 -c "import sys; assert sys.version_info >= (3, 8)" >nul 2>nul
        if %errorlevel%==0 (
            set "PY_CMD=python3"
        )
    )
)

if not defined PY_CMD (
    echo ============================================================
    echo   Python 3.8+ nao encontrado neste PC.
    echo ============================================================
    echo.
    echo Para usar o Copiloto AO VIVO lendo o MF2.exe, instale o Python 3:
    echo   Opcao 1 - Automatico via Windows ^(winget^):
    echo     winget install -e --id Python.Python.3.12
    echo.
    echo   Opcao 2 - Manual no site oficial:
    echo     https://www.python.org/downloads/
    echo     IMPORTANTE: Marque a caixa "Add Python to PATH" no instalador.
    echo.
    echo DICA: Se preferir NAO instalar nada, voce ainda pode abrir
    echo       index.html no Chrome/Edge e usar o modo "Vigiar Pasta de Save"
    echo       apontando para Documents\KoeiTecmo\mfdx_en\ .
    echo.
    choice /C IS /N /M "Deseja tentar instalar Python 3.12 agora via winget? [I]nstalar / [S]air: "
    if errorlevel 2 exit /b 1
    winget install -e --id Python.Python.3.12
    echo.
    echo Apos concluir a instalacao, feche esta janela e abra copiloto.bat novamente.
    pause
    exit /b 1
)

echo Iniciando MR2 DX Copiloto...
"%PY_CMD%" %PY_ARGS% "%~dp0mr2dx_bridge.py" %*
set "EXIT_CODE=%errorlevel%"
if not "%EXIT_CODE%"=="0" (
    echo.
    echo O Copiloto encerrou com erro ^(codigo %EXIT_CODE%^).
    pause
)
exit /b %EXIT_CODE%
