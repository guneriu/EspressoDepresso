.PHONY: help install dev build preview typecheck test check clean lan

PORT ?= 5173
PREVIEW_PORT ?= 4173

help: ## Show available commands
	@echo "EspressoDepresso — Available Make Targets:"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

install: ## Install npm dependencies
	npm install

dev: ## Start Vite dev server on LAN (--host) for Mac & Android testing
	npx vite --host --port $(PORT)

build: ## Type-check and build production PWA bundle into dist/
	npm run build

preview: build ## Build and serve production PWA preview on LAN (--host)
	npx vite preview --host --port $(PREVIEW_PORT)

typecheck: ## Run TypeScript type check only
	npx tsc -b --noEmit

test: ## Run unit and invariant tests
	node --test tests/*.test.ts

check: typecheck test build ## Run full type-check, tests, and production build verification

lan: ## Print local Wi-Fi IP URLs for Android Chrome testing
	@IP=$$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "localhost"); \
	echo "Dev server:     http://$$IP:$(PORT)"; \
	echo "PWA preview:    http://$$IP:$(PREVIEW_PORT)"

clean: ## Remove build artifacts and TypeScript caches
	rm -rf dist node_modules/.tmp
