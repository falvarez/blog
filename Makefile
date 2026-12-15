RSYNC := /opt/homebrew/bin/rsync

.PHONY: run build assets generate-prod deploy update-deps check-orbstack

run: check-orbstack
	docker compose up --build

build: check-orbstack
	docker compose build

assets: check-orbstack
	docker compose run --rm --no-deps assets sh -c "npm ci --no-audit --no-fund && node bin/build-assets.mjs"

generate-prod: assets
	docker compose run --rm --no-deps -v "$(PWD)/output_prod:/app/output_prod" sculpin sh -c "composer install --no-interaction --no-ansi --no-progress && find output_prod -mindepth 1 -delete && php -d intl.default_locale=es_ES vendor/bin/sculpin generate --env=prod --url=https://blog.falvarez.es"

update-deps: check-orbstack
	docker compose run --rm --no-deps sculpin sh -c "composer update --no-interaction --no-ansi --no-progress"
	docker compose run --rm --no-deps assets sh -c "npm update --no-audit --no-fund"

deploy: generate-prod
	$(RSYNC) -avze 'ssh' --iconv=utf-8-mac,utf-8 --exclude=".DS_Store" --exclude="*.bak" --delete output_prod/ fspeccyorg:/var/www/falvarez/blog.falvarez.es/public_html

check-orbstack:
	@if ! orbctl status 2>&1 | grep -q "Running"; then \
		echo "OrbStack is not running. Starting OrbStack..."; \
		orbctl start; \
		echo "Waiting for OrbStack to start..."; \
		while ! docker info > /dev/null 2>&1; do \
			sleep 1; \
		done; \
	fi
