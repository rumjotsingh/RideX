# Uber Clone

Monorepo scaffold for the rider and driver web clients, backend services, and local infrastructure.

## Requirements

- Node.js 20.19 or newer with npm
- Docker and Docker Compose

## Setup

```sh
cp .env.example .env
npm install
npm run dev
```

`npm run dev` waits for MongoDB, Redis, and RabbitMQ to become healthy, then launches the development commands for every backend workspace and both web apps. Vite prints the web app URLs; RabbitMQ's management UI is at [http://localhost:15672](http://localhost:15672). Press Ctrl+C to stop the apps, and run `npm run infra:down` to stop the infrastructure.

The frontend workspaces live in `apps/rider-web` and `apps/driver-web`. Backend workspaces live in `services/`; the API gateway provides OTP authentication, and the user service provides authenticated profile endpoints.

## Maps

The rider and driver apps use Leaflet and React Leaflet with OpenStreetMap raster tiles, Photon for autocomplete and reverse geocoding, and OSRM for route geometry, distance, and duration. Endpoints are centralized in `shared/maps/config.js` and can be overridden with `VITE_MAP_RASTER_TILE_URL` (an XYZ tile URL), `VITE_PHOTON_URL`, and `VITE_OSRM_URL` in the root `.env`. Both Vite apps load that root environment file.

No map API key or billing account is needed. The public OpenStreetMap tile server, Photon, and OSRM endpoints are community services with fair-use limits and no production availability guarantee; use appropriate hosted/self-hosted endpoints for production traffic. The driver's "Navigate" actions only open a normal Google Maps directions URL and do not load or call Google Maps APIs.

To run only the rider demo, start the API gateway, user service, and rider web app in separate terminals:

```sh
npm run --workspace @uber-clone/api-gateway start
npm run --workspace @uber-clone/user-service start
npm run --workspace @uber-clone/rider-web dev
```

The rider app defaults to the gateway at `http://localhost:3000` and user service at `http://localhost:3001`. Override these with `VITE_API_GATEWAY_URL` and `VITE_USER_SERVICE_URL` if needed.

The rider SPA supports direct routes for `/login`, `/home`, `/plan`, `/rides`, `/searching`, `/driver-found`, `/trip`, `/receipt`, `/activity`, `/profile`, `/terms`, and `/privacy`. Profile and ride routes require an active session and otherwise return to `/login`.

The API gateway exposes `POST /auth/send-otp` with `{"phone":"+14155552671"}`, `POST /auth/verify-otp` with `{"phone":"+14155552671","otp":"123456"}`, and `POST /auth/logout` with an `Authorization: Bearer <token>` header. OTPs and seven-day signed JWT bearer sessions are stored in Redis; `JWT_SECRET` must be a random secret of at least 32 characters and must be shared by all backend services. OTPs expire after five minutes, resend is limited to once per minute for each phone number, and codes allow five attempts. For development, the send endpoint returns the OTP in JSON and prints it to the gateway console; do not expose OTPs this way in production.

Start the user service with `npm run --workspace @uber-clone/user-service start`. Its authenticated profile endpoints are available at `http://localhost:3001/users/me` and use the same bearer token:

- `GET /users/me` returns `{"user":{"id":"...","phone":"+14155552671","firstName":null,"lastName":null,"email":null,"createdAt":"...","updatedAt":"..."}}`.
- `PATCH /users/me` accepts any non-empty subset of `firstName`, `lastName`, and `email`, for example `{"firstName":"Ada","lastName":"Lovelace","email":"ada@example.com"}`. Use `{"email":null}` to clear the email. Phone is set from the authenticated session and cannot be changed here.

User records are stored in MongoDB in the `users` collection with a unique, immutable phone number, optional first and last names, and an optional email. Mongoose manages `createdAt` and `updatedAt`. Names are trimmed, required when provided, and limited to 50 characters; email must be valid when provided and is limited to 254 characters. Redis is used to validate the existing bearer sessions.

## Ride API

Use the API gateway at `http://localhost:3000`; it forwards authenticated ride requests to the ride service. Request a ride with `POST /rides`:

```json
{
  "pickup": { "address": "Central Station", "latitude": 30.7333, "longitude": 76.7794 },
  "dropoff": { "address": "City Mall", "latitude": 30.741, "longitude": 76.783 },
  "rideType": "auto",
  "distanceKm": 6.7
}
```

Pickup and drop-off coordinates are required by the rider app to calculate the road distance. The service calculates the fare at ₹4/km and uses cash-only payment; clients cannot set the fare or payment method. `rideType` is `bike`, `auto`, `mini`, or `xl`.

- `GET /rides/:rideId` returns a ride to its rider or assigned driver.
- `GET /rides/history` returns rides where the authenticated user is the rider or assigned driver.
- `POST /rides/:rideId/accept` assigns the authenticated driver to a requested ride.
- `PATCH /rides/:rideId/status` advances the assigned driver's ride through `{"status":"arrived"}`, `{"status":"in_progress"}`, and `{"status":"completed"}`.
- `POST /rides/:rideId/cancel` cancels a requested, accepted, or arrived ride for either participant. Rides cannot be cancelled after they start.

Ride statuses progress from `requested` to `accepted` to `arrived` to `in_progress` to `completed`, or to `cancelled` before the trip starts. Unaccepted rides expire after two minutes by default; set `RIDE_REQUEST_TTL_MS` to override the interval.

Ride acceptance uses a conditional MongoDB update and a unique partial index so a ride can have one driver and a driver can have only one active ride.

## Messaging and live updates

Ride Service publishes persistent events to the durable topic exchange `ride_events`: `ride.requested`, `ride.accepted`, `ride.arrived`, `ride.started`, `ride.completed`, `ride.cancelled`, and `ride.expired`. Driver Service, Notification Service, and API Gateway each consume from their own durable queue (`driver.ride-events`, `notification.ride-events`, and `gateway.ride-events`). Failed deliveries are retried and eventually routed to a queue-specific dead-letter queue. Consumers use event IDs and Redis to ignore already-processed deliveries.

API Gateway hosts Socket.IO at `http://localhost:3000`. Connect with the signed bearer token in the Socket.IO auth payload (`{ auth: { token } }`). Each connection joins its private `user:<userId>` room; joining `ride:<rideId>` is authorized against Ride Service. The server emits `ride:new`, `ride:accepted`, `ride:status`, `ride:cancelled`, `ride:expired`, `driver:location`, and `rider:location`. Clients may request `ride:join` and `ride:leave`, and drivers may send validated `driver:location:update` messages for their assigned active ride. Ride status changes remain restricted to authenticated HTTP APIs.

Notification Service consumes lifecycle events independently and logs notification intents locally. No external SMS, email, or push provider is configured in this repository.

RabbitMQ's local dashboard is at [http://localhost:15672](http://localhost:15672). Replace the sample credentials and `JWT_SECRET` before deploying; the sample `.env` values are for local development only.

Stop the infrastructure with:

```sh
npm run infra:down
```

Persistent database and broker data is stored in Docker volumes. To remove that data, explicitly run `docker compose -f infrastructure/docker-compose.yml down -v`.

# RideX
