@echo off
rem Double-clic pour mettre le PC serveur a jour : derniere version stable (main), dependances, build.
rem Ensuite, lancer la partie avec lancer.cmd.
chcp 65001 >nul
cd /d "%~dp0"

where git >nul 2>nul
if errorlevel 1 (
  echo Git est introuvable. Installe-le avec : winget install Git.Git
  pause
  exit /b 1
)

echo Sauvegarde des profils avant la mise a jour...
call npm run sauvegarde -- --garder 10

echo.
echo Recuperation de la derniere version stable...
git switch main
if errorlevel 1 goto erreur
git pull --ff-only
if errorlevel 1 goto erreur

echo.
echo Installation des dependances...
call npm ci
if errorlevel 1 goto erreur

echo.
echo Construction du jeu...
call npm run build
if errorlevel 1 goto erreur

echo.
echo C'est a jour. Lance la partie avec lancer.cmd.
pause
exit /b 0

:erreur
echo.
echo La mise a jour s'est arretee : le message d'erreur est juste au-dessus.
echo Si git parle de modifications locales, demande de l'aide avant de forcer quoi que ce soit.
pause
exit /b 1
