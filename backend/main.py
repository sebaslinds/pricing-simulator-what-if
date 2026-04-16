import os
from typing import List, Literal

import pandas as pd
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


def get_cors_origins() -> list[str]:
    raw_origins = os.getenv("CORS_ORIGINS")
    if raw_origins:
        return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

    return [
        "http://127.0.0.1:3000",
        "http://localhost:3000",
    ]


app = FastAPI(title="Pricing Simulator")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


ScenarioName = Literal["normal", "discount", "cost_increase", "market_shock"]


class SimulationRequest(BaseModel):
    price: float
    cost: float
    volume: int = Field(ge=0)
    elasticity: float = Field(default=0, ge=0)
    scenario: ScenarioName = "normal"


class SimulationResponse(BaseModel):
    scenario: ScenarioName
    revenue: float
    profit: float
    margin: float
    optimized_price_suggestion: float
    max_profit_value: float
    insights: List[str]


@app.get("/health")
def healthcheck() -> dict[str, str]:
    return {"status": "ok"}


def apply_scenario_adjustments(payload: SimulationRequest) -> dict[str, float]:
    adjusted_values = {
        "price": payload.price,
        "cost": payload.cost,
        "volume": float(payload.volume),
    }

    if payload.scenario == "discount":
        adjusted_values["price"] *= 0.9
    elif payload.scenario == "cost_increase":
        adjusted_values["cost"] *= 1.15
    elif payload.scenario == "market_shock":
        adjusted_values["volume"] *= 0.8

    return adjusted_values


def build_scenarios(payload: SimulationRequest) -> pd.DataFrame:
    adjusted_values = apply_scenario_adjustments(payload)
    base_price = adjusted_values["price"]
    base_cost = adjusted_values["cost"]
    base_volume = adjusted_values["volume"]
    max_price = max(base_price * 2, base_cost * 2, 10.0)
    step = max(max_price / 40, 1.0)
    point_count = max(int(max_price / step), 1)
    candidate_prices = pd.Series(
        [round(index * step, 2) for index in range(point_count + 2)]
    )

    scenarios = pd.DataFrame({"price": candidate_prices})
    scenarios["price_change"] = (scenarios["price"] - base_price) / base_price if base_price != 0 else 0.0
    scenarios["new_volume"] = base_volume * (1 - payload.elasticity * scenarios["price_change"])
    scenarios["new_volume"] = scenarios["new_volume"].clip(lower=0)
    scenarios["revenue"] = scenarios["price"] * scenarios["new_volume"]
    scenarios["profit"] = (scenarios["price"] - base_cost) * scenarios["new_volume"]
    scenarios["margin"] = (scenarios["profit"] / scenarios["revenue"]).where(
        scenarios["revenue"] != 0, 0.0
    ) * 100
    return scenarios


def summarize_current_scenario(scenarios: pd.DataFrame, current_price: float) -> pd.Series:
    exact_match = scenarios[scenarios["price"] == round(current_price, 2)]
    if not exact_match.empty:
        return exact_match.iloc[0]

    nearest_index = (scenarios["price"] - current_price).abs().idxmin()
    return scenarios.loc[nearest_index]


def find_optimal_scenario(scenarios: pd.DataFrame) -> pd.Series:
    optimal_index = scenarios["profit"].idxmax()
    return scenarios.loc[optimal_index]


def generate_insights(
    payload: SimulationRequest, current: pd.Series, optimal: pd.Series
) -> List[str]:
    insights: List[str] = []
    adjusted_values = apply_scenario_adjustments(payload)
    optimized_price = float(optimal["price"])
    optimized_profit = float(optimal["profit"])
    optimized_volume = float(optimal["new_volume"])
    current_profit = float(current["profit"])
    current_volume = float(current["new_volume"])

    if payload.elasticity > 0:
        insights.append("Increasing price reduces volume based on the elasticity setting.")
    else:
        insights.append("Volume stays constant because elasticity is set to zero.")

    if payload.scenario != "normal":
        insights.append(
            f"Scenario '{payload.scenario}' adjusts the baseline to price {adjusted_values['price']:.2f}, "
            f"cost {adjusted_values['cost']:.2f}, and volume {adjusted_values['volume']:.0f}."
        )

    if optimized_profit > current_profit:
        insights.append(
            f"Optimal price point is {optimized_price:.2f}, which improves profit to {optimized_profit:.2f}."
        )
    else:
        insights.append(
            f"Current price is already near the best result, with profit at {current_profit:.2f}."
        )

    if optimized_price > payload.price:
        insights.append(
            f"A higher price can offset lower volume and still increase profit to {optimized_profit:.2f}."
        )
    elif optimized_price < payload.price:
        insights.append(
            f"A lower price may recover volume and improve profit, with modeled volume near {optimized_volume:.0f}."
        )
    else:
        insights.append(
            f"The current price keeps modeled volume near {current_volume:.0f} and is already the profit-maximizing point."
        )

    return insights


@app.post("/simulate", response_model=SimulationResponse)
def simulate(payload: SimulationRequest) -> SimulationResponse:
    scenarios = build_scenarios(payload)
    current = summarize_current_scenario(
        scenarios, apply_scenario_adjustments(payload)["price"]
    )
    optimal = find_optimal_scenario(scenarios)
    insights = generate_insights(payload, current, optimal)

    return SimulationResponse(
        scenario=payload.scenario,
        revenue=float(current["revenue"]),
        profit=float(current["profit"]),
        margin=float(current["margin"]),
        optimized_price_suggestion=float(optimal["price"]),
        max_profit_value=float(optimal["profit"]),
        insights=insights,
    )


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port)
