.PHONY: install update-deps dev build preview typecheck lint format test knip all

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

all: install dev
