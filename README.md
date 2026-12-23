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

The frontend workspaces live in `apps/rider-web` and `apps/driver-web`. Backend workspaces live in `services/`; the API gateway provides OTP authentication, and the user service provides authenticated profile endpoints.

Run the rider demo with the API gateway and user service running in separate terminals:

```sh
npm run --workspace @uber-clone/api-gateway start
npm run --workspace @uber-clone/user-service start
npm run --workspace @uber-clone/rider-web dev
```

The rider app defaults to the gateway at `http://localhost:3000` and user service at `http://localhost:3001`. Override these with `VITE_API_GATEWAY_URL` and `VITE_USER_SERVICE_URL` if needed.

The rider SPA supports direct routes for `/login`, `/home`, `/plan`, `/rides`, `/searching`, `/driver-found`, `/trip`, `/receipt`, `/activity`, `/profile`, `/terms`, and `/privacy`. Profile and ride routes require an active session and otherwise return to `/login`.

The API gateway exposes `POST /auth/send-otp` with `{"phone":"+14155552671"}`, `POST /auth/verify-otp` with `{"phone":"+14155552671","otp":"123456"}`, and `POST /auth/logout` with an `Authorization: Bearer <token>` header. OTPs and seven-day bearer sessions are stored in Redis. OTPs expire after five minutes, resend is limited to once per minute for each phone number, and codes allow five attempts. For development, the send endpoint returns the OTP in JSON and prints it to the gateway console; do not expose OTPs this way in production.

Start the user service with `npm run --workspace @uber-clone/user-service start`. Its authenticated profile endpoints are available at `http://localhost:3001/users/me` and use the same bearer token:

- `GET /users/me` returns `{"user":{"id":"...","phone":"+14155552671","firstName":null,"lastName":null,"email":null,"createdAt":"...","updatedAt":"..."}}`.
- `PATCH /users/me` accepts any non-empty subset of `firstName`, `lastName`, and `email`, for example `{"firstName":"Ada","lastName":"Lovelace","email":"ada@example.com"}`. Use `{"email":null}` to clear the email. Phone is set from the authenticated session and cannot be changed here.

User records are stored in MongoDB in the `users` collection with a unique, immutable phone number, optional first and last names, and an optional email. Mongoose manages `createdAt` and `updatedAt`. Names are trimmed, required when provided, and limited to 50 characters; email must be valid when provided and is limited to 254 characters. Redis is used to validate the existing bearer sessions.

Stop the infrastructure with:

```sh
npm run infra:down
```

Persistent database and broker data is stored in Docker volumes. To remove that data, explicitly run `docker compose -f infrastructure/docker-compose.yml down -v`.

# RideX
