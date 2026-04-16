# Pricing Simulator

A full-stack pricing simulator for testing commercial scenarios and identifying profit-maximizing price points. The project combines a FastAPI backend for simulation logic with a Next.js dashboard for interactive analysis, KPI tracking, and chart-based pricing exploration.

## Project Description

This project helps teams evaluate how pricing decisions affect revenue, profit, margin, and demand. Users can adjust price, cost, and volume assumptions from a dashboard, run simulations against the backend API, and inspect pricing curves to understand how performance changes across a range of price points.

The backend also supports scenario-based adjustments, elasticity-based volume modeling, optimal price suggestions, maximum profit analysis, and auto-generated business insights.

## Features

- Interactive pricing simulator dashboard
- FastAPI backend with `POST /simulate`
- Scenario support for `normal`, `discount`, `cost_increase`, and `market_shock`
- Revenue, profit, and margin calculation
- Elasticity-based demand simulation
- Optimized price suggestion and max profit output
- Business insights returned as a list of strings
- Recharts visualizations for revenue vs price and profit vs price
- Responsive KPI-driven UI styled like a SaaS analytics tool

## Tech Stack

- Frontend: Next.js, TypeScript, Tailwind CSS, Axios, Recharts
- Backend: FastAPI, Pydantic, Pandas, Uvicorn
- Language: Python and TypeScript

## Screenshots

Add screenshots here after running the app locally.

Suggested images:

- Dashboard overview
- Revenue vs price chart
- Profit vs price chart
- KPI cards and scenario controls

Example markdown:

```md
![Dashboard Overview](./screenshots/dashboard-overview.png)
![Revenue Chart](./screenshots/revenue-chart.png)
![Profit Chart](./screenshots/profit-chart.png)
```

## How To Run Locally

### 1. Start the backend

Open a terminal in `backend`:

```bash
cd backend
pip install -r requirements.txt
python main.py
```

The API will run at:

```text
http://127.0.0.1:8000
```

### 2. Start the frontend

Open a second terminal in `frontend`:

```bash
cd frontend
npm install
npm run dev
```

The frontend will run at:

```text
http://localhost:3000
```

### 3. Configure environment variables

Backend:

```bash
copy .env.example .env
```

Frontend:

```bash
copy .env.example .env.local
```

The frontend uses:

```bash
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

If your backend runs on a different host or port, update `frontend/.env.local` before starting the frontend.

Backend runtime settings:

- `PORT`: backend bind port. Defaults to `8000`
- `CORS_ORIGINS`: comma-separated allowed frontend origins

## Deployment Notes

- Backend binds to `0.0.0.0` and reads the runtime `PORT` environment variable.
- CORS is configured from `CORS_ORIGINS` so deployment platforms can set the frontend origin explicitly.
- Frontend API requests use `NEXT_PUBLIC_API_URL`.
- Generated directories such as `frontend/.next`, `frontend/node_modules`, and `backend/__pycache__` are ignored via `.gitignore`.

## API Overview

### Endpoint

```text
POST /simulate
```

### Example Request

```json
{
  "price": 120,
  "cost": 70,
  "volume": 500,
  "elasticity": 0.4,
  "scenario": "discount"
}
```

### Example Response

```json
{
  "scenario": "discount",
  "revenue": 54000,
  "profit": 19000,
  "margin": 35.19,
  "optimized_price_suggestion": 124.2,
  "max_profit_value": 24484,
  "insights": [
    "Increasing price reduces volume based on the elasticity setting.",
    "Scenario 'discount' adjusts the baseline to price 108.00, cost 70.00, and volume 500.",
    "Optimal price point is 124.20, which improves profit to 24484.00.",
    "A higher price can offset lower volume and still increase profit to 24484.00."
  ]
}
```

## Business Use Case

This simulator is useful for teams that need to make pricing decisions with better visibility into financial tradeoffs.

Typical use cases:

- Product teams evaluating price increases before launch
- Revenue operations teams modeling scenario-based growth plans
- Finance teams assessing profit sensitivity at different demand levels
- Sales leadership comparing aggressive volume strategies vs higher-margin pricing
- Founders validating monetization assumptions in early-stage SaaS products

By combining elasticity, optimization, and charting in one workflow, the project gives stakeholders a faster way to reason about pricing strategy instead of relying on static spreadsheets alone.
