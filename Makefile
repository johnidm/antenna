.PHONY: install update-deps dev build preview typecheck lint format test knip db-up db-down db-reset migrate migrate-deploy generate seed studio all reset

install:
	pnpm install --frozen-lockfile

update-deps:
	pnpm dlx npm-check-updates -u
	pnpm install

dev:
	pnpm dev

build:
	pnpm build

preview:
	pnpm preview

typecheck:
	pnpm typecheck

lint:
	pnpm lint

format:
	pnpm format

test:
	pnpm test

knip:
	pnpm knip

db-up:
	docker compose up -d db

db-down:
	docker compose down

db-reset:
	docker compose down -v
	docker compose up -d db
	@sleep 2
	pnpm exec prisma migrate deploy
	pnpm db:seed

migrate:
	pnpm exec prisma migrate dev

migrate-deploy:
	pnpm exec prisma migrate deploy

generate:
	pnpm exec prisma generate

seed:
	pnpm db:seed

studio:
	pnpm exec prisma studio

all: install db-up migrate-deploy seed dev

reset: db-reset
