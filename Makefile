# Raccourcis pour lancer le jeu. `make` tout court = partie en version optimisée.
# Sous Windows, make s'installe avec : winget install ezwinports.make
# Sans make : double-clic sur lancer.cmd.

.DEFAULT_GOAL := partie
.PHONY: partie dev simulation install pare-feu maj sauvegarde normalize test aide

# Installe les dépendances seulement quand package.json ou package-lock.json ont changé.
DEPS := node_modules/.package-lock.json

$(DEPS): package.json package-lock.json
	npm install
	node -e "require('fs').utimesSync('$(DEPS)', new Date(), new Date())"

partie: $(DEPS)
	npm run partie

dev: $(DEPS)
	npm run dev

# Partie de test avec de fausses personnes et des bots (données à part, hors du projet).
simulation: $(DEPS)
	npm run simulation

install:
	npm install

pare-feu:
	npm run pare-feu

# Met le PC serveur à jour : sauvegarde des profils, dernière version stable (main), dépendances, build.
# S'arrête si le jeu tourne encore ou si la sauvegarde échoue.
maj:
	node scripts/serveur-arrete.mjs
	npm run sauvegarde -- --garder 10
	git switch main
	git pull --ff-only
	npm ci
	npm run build

# Copie les profils et les parties (hors git) dans sauvegardes/<date>/.
sauvegarde:
	npm run sauvegarde

normalize: $(DEPS)
	npm run normalize

test: $(DEPS)
	npm test
	npm run test:import

aide:
	@echo make            build puis lance le jeu, version optimisee
	@echo make dev        lance en mode developpement, rechargement a chaud
	@echo make simulation partie de test avec de fausses personnes et des bots
	@echo make pare-feu   ouvre le pare-feu Windows, PowerShell administrateur
	@echo make maj        met le PC serveur a jour, version stable, apres une sauvegarde
	@echo make sauvegarde copie les profils et les parties dans sauvegardes/
	@echo make normalize  regenere les bibliotheques depuis les CSV
	@echo make test       tests unitaires et lecture des CSV
