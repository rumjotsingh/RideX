# Uber Clone

Monorepo scaffold for the rider and driver web clients, backend services, and local infrastructure.

## Requirements

- Node.js 20.19 or newer with npm
- Docker and Docker Compose

## Setup

```sh
cp .env.example .env
npm install
npm run infra:up
```

MongoDB, Redis, and RabbitMQ are available on the ports configured in `.env`. RabbitMQ's management UI is available at [http://localhost:15672](http://localhost:15672).

The frontend workspaces live in `apps/rider-web` and `apps/driver-web`. Backend workspaces live in `services/`. They are intentionally scaffolds; implement each service before running its `start` or `dev` script.

Stop the infrastructure with:

```sh
npm run infra:down
```

Persistent database and broker data is stored in Docker volumes. To remove that data, explicitly run `docker compose -f infrastructure/docker-compose.yml down -v`.

# RideX
