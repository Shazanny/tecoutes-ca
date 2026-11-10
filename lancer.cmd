@echo off
rem Double-clic pour lancer le jeu (version optimisee). Fermer la fenetre arrete le serveur.
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est introuvable. Installe-le depuis https://nodejs.org puis relance.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Installation des dependances, une seule fois...
  call npm install
  if errorlevel 1 goto erreur
)

call npm run partie
if errorlevel 1 goto erreur
exit /b 0

:erreur
echo.
echo Le serveur s'est arrete. S'il y a une erreur, elle est juste au-dessus.
pause
exit /b 1
