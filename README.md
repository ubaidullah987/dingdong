# Commonplace — local real-time chat

A self-hosted, Slack-style chat application. All services run on your machine: the API and Socket.IO server use PostgreSQL, and image attachments are stored in the local `server/uploads` folder. There are no external API keys or cloud dependencies.

## Project tree

```text
.
├── client
│   ├── .env.example
│   ├── .gitignore
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   ├── postcss.config.js
│   ├── src
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── tailwind.config.js
│   └── vite.config.js
├── server
│   ├── .env.example
│   ├── .gitignore
│   ├── package-lock.json
│   ├── package.json
│   ├── prisma.config.ts
│   ├── prisma
│   │   ├── schema.prisma
│   │   └── seed.js
│   ├── src
│   │   ├── routes
│   │   │   ├── auth.js
│   │   │   ├── channels.js
│   │   │   ├── messages.js
│   │   │   └── users.js
│   │   ├── auth.js
│   │   ├── index.js
│   │   ├── prisma.js
│   │   └── socket.js
│   └── uploads (created automatically)
└── README.md
```

## Requirements

- Node.js 20.19 or newer (or 22.12+) and npm.
- PostgreSQL 14 or newer, running locally.

## Run locally

1. Create a local PostgreSQL database:

   ```sql
   CREATE DATABASE local_chat;
   ```

2. Configure and migrate the backend:

   ```powershell
   cd server
   Copy-Item .env.example .env
   # Update DATABASE_URL credentials in .env to match your local PostgreSQL.
   npm install
   npx prisma generate
   npx prisma migrate dev --name init
   npm run db:seed
   npm run dev
   ```

   The seed command creates the `#general` channel. New registrations automatically join it. Set `JWT_SECRET` in `.env` to a long, unique random value before using the app beyond local development.

3. In a second terminal configure and start the frontend:

   ```powershell
   cd client
   Copy-Item .env.example .env
   npm install
   npm run dev
   ```

4. Open [http://localhost:5173](http://localhost:5173) and create an account. Use another browser profile or private window to test multiple users, direct messages, presence, and typing indicators.

## Local configuration

- The backend defaults to `http://localhost:4000`, with the frontend at `http://localhost:5173`.
- Auth uses a signed JWT in an `httpOnly`, `SameSite=Lax` cookie. The cookie is marked `Secure` only when `NODE_ENV=production`.
- Socket.IO authenticates with the same cookie. Online presence is held in memory per Node process and accounts for multiple open tabs.
- Images are limited to 10 MB and stored under `server/uploads`; the directory is created when the server starts.
- Only channel members can read channel messages or join its socket room. Channel membership changes/invitations are not included; private channels are created with their creator as the initial admin.

## Optional SQLite quick test

The checked-in Prisma schema targets PostgreSQL. To use SQLite locally, change `provider = "postgresql"` to `provider = "sqlite"` in `server/prisma/schema.prisma`, remove each `@db.Uuid` native-type annotation, and replace `DATABASE_URL` with `file:./dev.db` in `server/.env`. The backend selects the matching Prisma driver adapter from that URL. Then run `npx prisma generate`, `npx prisma migrate dev --name init`, and `npm run db:seed` from `server`. Restore the PostgreSQL provider, native-type annotations, and URL before using a PostgreSQL database. SQLite is for local experimentation only.
