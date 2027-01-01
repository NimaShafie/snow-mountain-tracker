<div align="center">

# ❄️ Snow Mountain Tracker

**Plan your perfect day on the mountain.**

Real-time snow conditions, an interactive resort map, and instant lift-ticket booking — all in one place.

</div>

---

## About

Snow Mountain Tracker helps skiers and snowboarders decide where to go and get on the slopes faster. Check live snowfall and weather at resorts near you, explore the mountain on an interactive map, and book your lift tickets in a few taps — with confirmations delivered straight to your inbox.

Whether you're chasing fresh powder or planning a weekend getaway, Snow Mountain Tracker puts everything you need to hit the mountain in one place.

## What You Can Do

- **🗺️ Explore resorts** — Discover ski resorts near you on a fast, interactive map.
- **🌨️ Know before you go** — See real-time snowfall, temperature, and conditions at every resort.
- **🎟️ Book lift tickets** — Reserve and pay for your tickets in minutes, with QR-code and PDF confirmations.
- **📍 Find what's close** — Automatic location detection surfaces the mountains nearest to you.
- **🔐 Your account, your trips** — Securely sign in to manage bookings and keep your details safe.

## Getting Started

The fastest way to run Snow Mountain Tracker is with Docker:

```bash
docker-compose up --build
```

Then open **http://localhost:3000** in your browser.

> You'll need accounts with the mapping, weather, and location providers to supply API keys. Copy each `*.env.example` file to its real counterpart (drop the `.example` suffix) and fill in your keys before starting. See [`docs/SETUP.md`](docs/SETUP.md) for the full walkthrough.

## Project Layout

```
backend/    API, bookings, accounts, and data services
frontend/   The web application
database/   Schema and data
```

## Contributing

Contributions are welcome. Please open an issue to discuss significant changes before submitting a pull request.

## License

Released under the terms described in [LICENSE](LICENSE).
