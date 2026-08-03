@echo off
:: ============================================================
:: chokko-dmn.bat  ??? CLI unificado para Chokko DMN
:: ============================================================
:: Uso:
::   chokko-dmn compile                 compila todos los .dmn
::   chokko-dmn compile discount-rule   compila solo discount-rule.dmn
::   chokko-dmn eval                    evalua la primera regla encontrada
::   chokko-dmn eval    discount-rule   compila y evalua discount-rule
:: ============================================================
setlocal

set COMMAND=%1
set RULE=%2
set SCRIPT_ROOT=%~dp0..

if "%COMMAND%"=="" goto usage
if /i "%COMMAND%"=="compile" goto compile
if /i "%COMMAND%"=="eval"    goto eval
if /i "%COMMAND%"=="help"    goto usage
goto usage

:compile
node "%SCRIPT_ROOT%\scripts\compile-dmns.js" %RULE%
goto end

:eval
node "%SCRIPT_ROOT%\scripts\eval-dmn.js" %RULE%
goto end

:usage
echo.
echo  Chokko DMN - CLI de reglas de negocio
echo.
echo  Uso: chokko-dmn ^<comando^> [rule-name]
echo.
echo  Comandos:
echo    compile [rule-name]   Compila el .dmn indicado (o todos si se omite)
echo    eval    [rule-name]   Compila y evalua la regla con su payload YAML
echo.
echo  Ejemplos:
echo    chokko-dmn compile
echo    chokko-dmn compile discount-rule
echo    chokko-dmn eval
echo    chokko-dmn eval discount-rule
echo.
echo  Configuracion: CHOKKO_HOME o chokko.config.json en la raiz del proyecto.
echo.
exit /b 1

:end
endlocal

