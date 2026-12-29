# Poste Insight

**A monitoring platform for post offices: performance dashboards, demand forecasts, and live anomaly alerts explained in plain language by AI.**

![React](https://img.shields.io/badge/React-18-087EA4?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-5FA04E?logo=nodedotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Prisma-4169E1?logo=postgresql&logoColor=white)
![ECharts](https://img.shields.io/badge/Apache_ECharts-6-AA344D?logo=apacheecharts&logoColor=white)
![Ollama](https://img.shields.io/badge/LLM-Ollama_or_hosted-111827?logo=ollama&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

![Client forecast for one office, with an AI recommendation](docs/images/forecast-ai-insight.png)

Built during an internship at La Poste Tunisienne. All the data shown here is simulated.

## Highlights

- **Dashboards at two levels:** administrators follow the whole network and compare offices, while each manager sees their own office next to the network average.
- **Forecasts:** expected clients, revenue and operations, with confidence intervals and the change from last month.
- **AI recommendations:** a language model turns each office's forecast into a short explanation and a concrete action.
- **Explained anomalies:** the AI describes each unusual operation, rates its severity and points out recurring patterns.
- **Live alerts:** medium and high severity anomalies reach the right people immediately, without refreshing the page.
- **Satisfaction index:** estimates client satisfaction from complaints, waiting time, processing time and parcel delays.
- **Private AI option:** the language model can run locally with Ollama, or on a hosted service by changing three settings.

## Architecture

![Architecture: a React app calls a Node.js API that reads a BI and machine learning API, PostgreSQL and a language model](docs/images/architecture.svg)

The forecasts and anomaly scores come from a separate BI and machine learning API. This repository includes a simulated version of it, with 100 offices and two years of history, so the platform runs on its own. The real API can replace it by changing the address and key in the settings.

## Design choices

| Choice | Why |
|---|---|
| Data is copied on a schedule | dashboards stay fast, and keep working if the BI API is unavailable |
| Metrics are calculated on request | rankings and trends always match the latest data |
| The AI decides severity, not the anomaly score | an unusual operation is not always a risky one |
| AI calls go through a rate-limited queue | a burst of anomalies never exceeds the provider's limits |
| Notifications are saved before being sent | nobody misses an alert because they were offline |
| New users receive a single-use link, never a password | nobody else ever sees their password, including administrators |

## Screenshots

**The network dashboard, with the office ranking**
![Network dashboard](docs/images/network-dashboard.png)

**An anomaly explained by the AI, with a recurring pattern detected**
![Anomaly detail](docs/images/anomaly-detail.png)

**One office's indicators, compared with the previous period**
![Office dashboard](docs/images/office-dashboard.png)

<details>
<summary><b>More: network forecasts, notifications</b></summary>

**Revenue forecast for the whole network**
![Network revenue forecast](docs/images/network-forecast.png)

**Live notifications**
![Notification panel](docs/images/notifications.png)

</details>

## Run it

Requires Docker.

```bash
cp .env.example .env             # replace the "changeme" values

docker compose build
docker compose run --rm mock-bi-api npm run generate:all     # create the simulated data
docker compose up -d
docker compose exec backend npx prisma migrate deploy        # create the database tables
docker compose restart backend
```

| Interface | Address |
|---|---|
| Web app | http://localhost:5173 |
| API | http://localhost:4000 |
| Emails sent by the app | http://localhost:8025 |

Sign in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` from your `.env` file. The interface is in French.

**AI features** need a language model. Choose one:

- **Local:** `docker compose --profile local-llm up -d`, then `docker compose exec ollama ollama pull llama3.1`
- **Hosted:** set `LLM_API_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` in `.env` for any OpenAI-compatible service

## Tests

The backend, frontend and simulated API each have their own test suite:

```bash
docker compose exec backend npm test
docker compose exec frontend npm test
docker compose exec mock-bi-api npm test
```

## Project structure

```
├── backend/         Express API: accounts, data sync, metrics, AI analysis, alerts
├── frontend/        React application
├── mock-bi-api/     simulated BI and machine learning API
├── postgres-init/   creates the test database
└── docker-compose.yml
```
