# Nuer SDA Hymnal Backend

Express and MongoDB API for the Nuer SDA Hymnal. This repository contains the backend only; the React client is built and packaged separately.

## Deploy on Render

1. Connect this repository to Render using **New → Blueprint**. Render reads `render.yaml`.
2. Enter `MONGODB_URI` in Render's private environment settings. Render generates `SESSION_SECRET`.
3. Ensure MongoDB Atlas allows connections from the Render service's outbound IP addresses. Do not expose the database to all IP addresses.
4. Wait for `/api/health` to pass, then check `https://<service>.onrender.com/api/health`.

The backend always allows the Capacitor Android WebView origin, `https://localhost`. Set `CLIENT_ORIGIN` to a comma-separated list of any additional exact browser origins, such as `https://bolgatluakthoan.github.io`.

The free Render plan may suspend after inactivity. The first request after a pause can take longer.

## Local development

Copy `.env.example` to `.env`, set `MONGODB_URI` and a `SESSION_SECRET` of at least 32 characters, then run `npm install` and `npm start`. The default client origin is `http://localhost:5173`.

Never commit `.env` or paste database credentials into public issue trackers or chat.
