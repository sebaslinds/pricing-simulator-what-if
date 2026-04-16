"use client";

import axios from "axios";
import { ChangeEvent, useEffect, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type ScenarioName = "Normal" | "Discount Campaign" | "Cost Increase" | "Market Shock";
type ApiScenarioName = "normal" | "discount" | "cost_increase" | "market_shock";

type FormState = {
  price: number;
  cost: number;
  volume: number;
};

type ScenarioConfig = {
  scenario: ScenarioName;
  apiScenario: ApiScenarioName;
  description: string;
  priceMultiplier: number;
  costMultiplier: number;
  volumeMultiplier: number;
  elasticity: number;
};

type SimulationResult = {
  scenario?: ApiScenarioName;
  revenue: number;
  profit: number;
  margin: number;
  optimized_price_suggestion?: number;
  max_profit_value?: number;
  insights?: string[];
};

type ChartPoint = {
  price: number;
  revenue: number;
  profit: number;
};

type SimulationPayload = FormState & {
  scenario: ApiScenarioName;
  elasticity: number;
};

type ThemeMode = "light" | "dark";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

const initialValues: FormState = {
  price: 120,
  cost: 70,
  volume: 500,
};

const scenarioOptions: ScenarioConfig[] = [
  {
    scenario: "Normal",
    apiScenario: "normal",
    description: "Uses the baseline price, cost, and volume.",
    priceMultiplier: 1,
    costMultiplier: 1,
    volumeMultiplier: 1,
    elasticity: 0.9,
  },
  {
    scenario: "Discount Campaign",
    apiScenario: "discount",
    description: "Promotional pricing softens price but expands demand.",
    priceMultiplier: 0.9,
    costMultiplier: 1,
    volumeMultiplier: 1.2,
    elasticity: 1.4,
  },
  {
    scenario: "Cost Increase",
    apiScenario: "cost_increase",
    description: "Higher input costs compress margin and slightly soften demand.",
    priceMultiplier: 1,
    costMultiplier: 1.15,
    volumeMultiplier: 0.96,
    elasticity: 0.75,
  },
  {
    scenario: "Market Shock",
    apiScenario: "market_shock",
    description: "Demand weakens while costs rise under external pressure.",
    priceMultiplier: 0.95,
    costMultiplier: 1.08,
    volumeMultiplier: 0.72,
    elasticity: 1.8,
  },
];

const navigationItems = [
  { label: "Dashboard", active: true },
  { label: "Simulation", active: false },
  { label: "Insights", active: false },
];

const THEME_STORAGE_KEY = "pricing-simulator-theme";
const SAMPLE_RESULT: SimulationResult = {
  scenario: "normal",
  revenue: 60000,
  profit: 25000,
  margin: 41.67,
  optimized_price_suggestion: 128,
  max_profit_value: 27800,
  insights: [
    "Baseline pricing is healthy, with margin staying above 40% at the current mix.",
    "There is room to test a modest price increase before revenue sensitivity becomes a risk.",
    "Volume remains the strongest driver of upside under the default scenario.",
  ],
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);

const formatPercent = (value: number) => `${value.toFixed(2)}%`;

const roundValue = (value: number) => Math.round(value * 100) / 100;

const getScenarioConfig = (scenario: ScenarioName) =>
  scenarioOptions.find((option) => option.scenario === scenario) ?? scenarioOptions[0];

const buildSimulationPayload = (form: FormState, scenario: ScenarioName): SimulationPayload => {
  const config = getScenarioConfig(scenario);

  return {
    scenario: config.apiScenario,
    elasticity: config.elasticity,
    price: roundValue(form.price),
    cost: roundValue(form.cost),
    volume: Math.max(0, Math.round(form.volume)),
  };
};

const buildScenarioPreview = (form: FormState, scenario: ScenarioName): FormState => {
  const config = getScenarioConfig(scenario);

  return {
    price: roundValue(form.price * config.priceMultiplier),
    cost: roundValue(form.cost * config.costMultiplier),
    volume: Math.max(0, Math.round(form.volume * config.volumeMultiplier)),
  };
};

const getScenarioLabel = (scenario?: ApiScenarioName) =>
  scenarioOptions.find((option) => option.apiScenario === scenario)?.scenario ?? "Normal";

const generateChartData = ({ price, cost, volume }: FormState): ChartPoint[] => {
  const safePeak = Math.max(price * 1.6, cost * 2, 25);
  const maxPrice = Math.ceil(safePeak / 10) * 10;
  const step = Math.max(5, Math.ceil(maxPrice / 12 / 5) * 5);
  const points: ChartPoint[] = [];

  for (let currentPrice = 0; currentPrice <= maxPrice; currentPrice += step) {
    points.push({
      price: currentPrice,
      revenue: currentPrice * volume,
      profit: (currentPrice - cost) * volume,
    });
  }

  if (points[points.length - 1]?.price !== price) {
    points.push({
      price,
      revenue: price * volume,
      profit: (price - cost) * volume,
    });
  }

  return points.sort((left, right) => left.price - right.price);
};

const getInsightTone = (insight: string): "important" | "positive" | "neutral" => {
  const normalized = insight.toLowerCase();

  if (
    normalized.includes("risk") ||
    normalized.includes("decline") ||
    normalized.includes("drop") ||
    normalized.includes("warning") ||
    normalized.includes("pressure") ||
    normalized.includes("decrease")
  ) {
    return "important";
  }

  if (
    normalized.includes("increase") ||
    normalized.includes("opportunity") ||
    normalized.includes("improve") ||
    normalized.includes("growth") ||
    normalized.includes("optimize")
  ) {
    return "positive";
  }

  return "neutral";
};

export default function Home() {
  const [form, setForm] = useState<FormState>(initialValues);
  const [scenario, setScenario] = useState<ScenarioName>("Normal");
  const [result, setResult] = useState<SimulationResult | null>(SAMPLE_RESULT);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [hasLiveResult, setHasLiveResult] = useState(false);
  const requestSequence = useRef(0);
  const simulationPayload = buildSimulationPayload(form, scenario);
  const scenarioPreview = buildScenarioPreview(form, scenario);
  const activeScenario = getScenarioConfig(scenario);
  const chartData = generateChartData(scenarioPreview);

  const updateField =
    (field: keyof FormState) => (event: ChangeEvent<HTMLInputElement>) => {
      const parsedValue = Number(event.target.value);
      const value = Number.isFinite(parsedValue) ? parsedValue : 0;
      setForm((current) => ({ ...current, [field]: value }));
    };

  const updateScenario = (event: ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value as ScenarioName;
    setScenario(value);
  };

  const handleSimulate = async (payload: SimulationPayload, signal?: AbortSignal) => {
    const requestId = requestSequence.current + 1;
    requestSequence.current = requestId;
    setLoading(true);
    setError(null);

    try {
      const response = await axios.post<SimulationResult>(`${API_URL}/simulate`, payload, { signal });
      if (requestId === requestSequence.current) {
        setResult(response.data);
        setHasLiveResult(true);
      }
    } catch (simulationError) {
      if (axios.isCancel(simulationError)) {
        return;
      }

      if (requestId === requestSequence.current) {
        setError("Unable to reach the backend. Check that the FastAPI server is running.");
      }
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const nextTheme: ThemeMode =
      storedTheme === "dark" || storedTheme === "light"
        ? storedTheme
        : systemPrefersDark
          ? "dark"
          : "light";

    setTheme(nextTheme);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      void handleSimulate(simulationPayload, controller.signal);
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, [form.price, form.cost, form.volume, scenario]);

  const kpis = [
    {
      label: "Revenue",
      value: result ? formatCurrency(result.revenue) : "--",
      note: "Topline generated by the selected market condition.",
      icon: "trend-up" as const,
    },
    {
      label: "Profit",
      value: result ? formatCurrency(result.profit) : "--",
      note: "Unit economics after cost are reflected here.",
      icon: "spark" as const,
    },
    {
      label: "Margin",
      value: result ? formatPercent(result.margin) : "--",
      note: "Profitability ratio across the current scenario.",
      icon: "ratio" as const,
    },
  ];
  const statusLabel = loading ? "Syncing" : hasLiveResult ? "Updated" : "Preview";
  const refreshLabel = loading ? "In progress" : hasLiveResult ? "Live" : "Sample";
  const insights = result?.insights ?? SAMPLE_RESULT.insights ?? [];

  return (
    <div className="min-h-screen bg-transparent text-slate-950 transition-colors duration-200 dark:text-slate-50">
      <div className="mx-auto flex min-h-screen max-w-[1600px] flex-col lg:flex-row">
        <aside className="border-b border-slate-200/80 bg-white/80 px-5 py-5 backdrop-blur md:px-6 dark:border-slate-800/80 dark:bg-slate-950/75 lg:min-h-screen lg:w-72 lg:border-b-0 lg:border-r lg:px-7 lg:py-8">
          <div className="flex items-center justify-between lg:block">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-950 text-sm font-semibold text-white shadow-sm transition-transform duration-200 hover:scale-[1.02] dark:bg-white dark:text-slate-950">
                PS
              </div>
              <div className="mt-0 lg:mt-7">
                <p className="text-xs font-medium uppercase tracking-[0.28em] text-slate-500 dark:text-slate-400">
                  Workspace
                </p>
                <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
                  Pricing Simulator
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-sm transition-all duration-200 hover:border-slate-300 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:text-white"
                onClick={() => setTheme((current) => (current === "light" ? "dark" : "light"))}
                type="button"
              >
                <span>{theme === "light" ? "Dark" : "Light"}</span>
                <span className="text-sm">{theme === "light" ? "Moon" : "Sun"}</span>
              </button>
              <div className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300 lg:inline-flex">
                Live
              </div>
            </div>
          </div>

          <nav className="mt-7 flex gap-2.5 overflow-x-auto pb-1 lg:mt-10 lg:flex-col lg:overflow-visible lg:pb-0">
            {navigationItems.map((item) => (
              <button
                key={item.label}
                className={`flex min-w-fit items-center justify-between rounded-2xl px-4 py-3.5 text-left text-sm font-medium transition-all duration-200 ${
                  item.active
                    ? "bg-slate-950 text-white shadow-sm dark:bg-white dark:text-slate-950"
                    : "border border-slate-200 bg-white text-slate-600 hover:-translate-y-0.5 hover:border-slate-300 hover:text-slate-950 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
                }`}
                type="button"
              >
                <span>{item.label}</span>
                <span
                  className={`ml-6 text-xs ${
                    item.active ? "text-slate-300 dark:text-slate-500" : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {item.active ? "Current" : "View"}
                </span>
              </button>
            ))}
          </nav>

          <div className="mt-7 grid gap-3 sm:grid-cols-3 lg:mt-10 lg:grid-cols-1">
            <SidebarStat label="Endpoint" value="Connected" />
            <SidebarStat label="Scenario" value={scenario} />
            <SidebarStat label="Status" value={statusLabel} />
          </div>
        </aside>

        <main className="flex-1 px-5 py-6 sm:px-6 sm:py-7 lg:px-10 lg:py-9">
          <header className="flex animate-[fadeIn_360ms_ease-out] flex-col gap-5 border-b border-slate-200/80 pb-7 dark:border-slate-800/80 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.28em] text-slate-500 dark:text-slate-400">
                Dashboard
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white lg:text-[2rem]">
                Pricing Simulator
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                Explore pricing inputs, compare scenario pressure, and inspect revenue and profit
                curves in one workspace.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <HeaderBadge label="API" value={`${API_URL}/simulate`} />
              <HeaderBadge label="Refresh" value={refreshLabel} />
            </div>
          </header>

          {!hasLiveResult ? (
            <section className="mt-5 animate-[fadeIn_360ms_ease-out] rounded-2xl border border-sky-200/70 bg-gradient-to-r from-sky-50 to-white px-5 py-4 shadow-sm dark:border-sky-900/50 dark:from-sky-950/30 dark:to-slate-950">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.24em] text-sky-700 dark:text-sky-300">
                    Preview State
                  </p>
                  <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">
                    Sample metrics are shown until the first live simulation completes.
                  </p>
                </div>
                <div className="inline-flex items-center rounded-full border border-sky-200 bg-white px-3 py-1.5 text-xs font-medium text-sky-700 dark:border-sky-900/60 dark:bg-slate-950 dark:text-sky-300">
                  Interactive demo data
                </div>
              </div>
            </section>
          ) : null}

          <section className="mt-7 grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
            <aside className="space-y-5">
              <DashboardPanel
                eyebrow="Simulation"
                title="Controls"
                description="Tune your pricing assumptions and rerun the model at any time."
              >
                <div className="space-y-4">
                  <SliderField
                    label="Price"
                    helper="Unit selling price"
                    min={0}
                    max={500}
                    step={1}
                    value={form.price}
                    display={formatCurrency(form.price)}
                    onChange={updateField("price")}
                  />
                  <SliderField
                    label="Cost"
                    helper="Unit cost basis"
                    min={0}
                    max={500}
                    step={1}
                    value={form.cost}
                    display={formatCurrency(form.cost)}
                    onChange={updateField("cost")}
                  />
                  <SliderField
                    label="Volume"
                    helper="Projected units sold"
                    min={0}
                    max={10000}
                    step={10}
                    value={form.volume}
                    display={form.volume.toLocaleString("en-US")}
                    onChange={updateField("volume")}
                  />
                  <SelectField
                    label="Scenario"
                    helper="Apply a named market condition to the simulation."
                    onChange={updateScenario}
                    options={scenarioOptions}
                    value={scenario}
                  />
                </div>

                <button
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-white disabled:shadow-none disabled:hover:bg-slate-700 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 dark:disabled:bg-slate-300 dark:disabled:text-slate-700 dark:disabled:hover:bg-slate-300"
                  disabled={loading}
                  onClick={() => void handleSimulate(simulationPayload)}
                  type="button"
                >
                  {loading ? (
                    <>
                      <LoadingSpinner />
                      <span>Running simulation...</span>
                    </>
                  ) : (
                    "Run simulation"
                  )}
                </button>

                {error ? <AlertMessage message={error} /> : null}
              </DashboardPanel>

              <DashboardPanel
                eyebrow="Insights"
                title="Active scenario"
                description={activeScenario.description}
              >
                <div className="grid gap-3">
                  {!hasLiveResult ? (
                    <PlaceholderNote message="Preview values are based on default inputs until the first backend response arrives." />
                  ) : null}
                  <CompactMetric label="Scenario" value={scenario} />
                  <CompactMetric label="Price" value={formatCurrency(scenarioPreview.price)} />
                  <CompactMetric label="Cost" value={formatCurrency(scenarioPreview.cost)} />
                  <CompactMetric label="Volume" value={scenarioPreview.volume.toLocaleString("en-US")} />
                  <CompactMetric label="Elasticity" value={simulationPayload.elasticity.toFixed(2)} />
                </div>
              </DashboardPanel>
            </aside>

            <section className="space-y-5">
              <section className="grid gap-4 md:grid-cols-3">
                {kpis.map((kpi) => (
                  <KpiCard
                    key={kpi.label}
                    icon={kpi.icon}
                    label={kpi.label}
                    note={kpi.note}
                    value={kpi.value}
                  />
                ))}
              </section>

              <section className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_300px]">
                <DashboardPanel
                  eyebrow="Dashboard"
                  title="Revenue vs price"
                  description="Understand topline sensitivity across the simulated price range."
                >
                  <ChartFrame
                    subtitle="Modeled revenue across the active price band with the current scenario highlighted."
                    title="Revenue curve"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 18, right: 18, left: -12, bottom: 8 }}>
                        <defs>
                          <linearGradient id="revenueFill" x1="0" x2="0" y1="0" y2="1">
                            <stop
                              offset="0%"
                              stopColor={theme === "dark" ? "#60a5fa" : "#0f172a"}
                              stopOpacity={0.26}
                            />
                            <stop
                              offset="100%"
                              stopColor={theme === "dark" ? "#60a5fa" : "#0f172a"}
                              stopOpacity={0.03}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          horizontal
                          stroke={theme === "dark" ? "rgba(51, 65, 85, 0.7)" : "rgba(148, 163, 184, 0.18)"}
                          strokeDasharray="3 5"
                          vertical={false}
                        />
                        <XAxis
                          axisLine={false}
                          dataKey="price"
                          tick={{ fill: theme === "dark" ? "#94a3b8" : "#64748b", fontSize: 12 }}
                          tickFormatter={(value: number) => `$${value}`}
                          tickLine={false}
                          tickMargin={10}
                          dy={6}
                        />
                        <YAxis
                          axisLine={false}
                          tick={{ fill: theme === "dark" ? "#94a3b8" : "#64748b", fontSize: 12 }}
                          tickFormatter={(value: number) => `$${Math.round(value / 1000)}k`}
                          tickLine={false}
                          tickMargin={10}
                          width={64}
                        />
                        <Tooltip
                          cursor={{
                            stroke: theme === "dark" ? "rgba(148, 163, 184, 0.35)" : "rgba(15, 23, 42, 0.15)",
                            strokeDasharray: "4 4",
                          }}
                          contentStyle={{
                            borderRadius: "16px",
                            border:
                              theme === "dark"
                                ? "1px solid rgba(51, 65, 85, 1)"
                                : "1px solid rgba(226, 232, 240, 1)",
                            backgroundColor: theme === "dark" ? "rgba(15, 23, 42, 0.96)" : "#ffffff",
                            color: theme === "dark" ? "#e2e8f0" : "#0f172a",
                            boxShadow:
                              theme === "dark"
                                ? "0 16px 36px -22px rgba(2, 6, 23, 0.9)"
                                : "0 16px 36px -22px rgba(15, 23, 42, 0.28)",
                          }}
                          itemStyle={{ color: theme === "dark" ? "#e2e8f0" : "#0f172a" }}
                          labelStyle={{ color: theme === "dark" ? "#94a3b8" : "#64748b", marginBottom: 8 }}
                          formatter={(value: number) => formatCurrency(value)}
                          labelFormatter={(value: number) => `Price: ${formatCurrency(value)}`}
                        />
                        <ReferenceLine
                          stroke={theme === "dark" ? "#cbd5e1" : "#0f172a"}
                          strokeDasharray="5 5"
                          x={simulationPayload.price}
                        />
                        <Area
                          dataKey="revenue"
                          dot={false}
                          fill="url(#revenueFill)"
                          fillOpacity={1}
                          isAnimationActive
                          name="Revenue"
                          stroke={theme === "dark" ? "#f8fafc" : "#0f172a"}
                          strokeLinecap="round"
                          strokeWidth={3}
                          type="monotone"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </ChartFrame>
                </DashboardPanel>

                <DashboardPanel
                  eyebrow="Summary"
                  title="Snapshot"
                  description="Current outputs for the selected assumptions."
                >
                  <div className="grid gap-3">
                    {!hasLiveResult ? (
                      <PlaceholderNote message="This summary is seeded with sample output so the dashboard stays informative on first load." />
                    ) : null}
                    <SnapshotRow
                      label="Scenario"
                      value={result?.scenario ? getScenarioLabel(result.scenario) : scenario}
                    />
                    <SnapshotRow label="Revenue" value={result ? formatCurrency(result.revenue) : "--"} />
                    <SnapshotRow label="Profit" value={result ? formatCurrency(result.profit) : "--"} />
                    <SnapshotRow label="Margin" value={result ? formatPercent(result.margin) : "--"} />
                  </div>
                </DashboardPanel>
              </section>

              <DashboardPanel
                eyebrow="Insights"
                title="Profit vs price"
                description="See where pricing shifts improve or compress profitability."
              >
                <ChartFrame
                  subtitle="Projected profit distribution over price, including the breakeven baseline."
                  title="Profit curve"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 18, right: 18, left: -12, bottom: 8 }}>
                      <defs>
                        <linearGradient id="profitFill" x1="0" x2="0" y1="0" y2="1">
                          <stop
                            offset="0%"
                            stopColor={theme === "dark" ? "#38bdf8" : "#2563eb"}
                            stopOpacity={0.28}
                          />
                          <stop
                            offset="100%"
                            stopColor={theme === "dark" ? "#38bdf8" : "#2563eb"}
                            stopOpacity={0.04}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        horizontal
                        stroke={theme === "dark" ? "rgba(51, 65, 85, 0.7)" : "rgba(148, 163, 184, 0.18)"}
                        strokeDasharray="3 5"
                        vertical={false}
                      />
                      <XAxis
                        axisLine={false}
                        dataKey="price"
                        tick={{ fill: theme === "dark" ? "#94a3b8" : "#64748b", fontSize: 12 }}
                        tickFormatter={(value: number) => `$${value}`}
                        tickLine={false}
                        tickMargin={10}
                        dy={6}
                      />
                      <YAxis
                        axisLine={false}
                        tick={{ fill: theme === "dark" ? "#94a3b8" : "#64748b", fontSize: 12 }}
                        tickFormatter={(value: number) => `$${Math.round(value / 1000)}k`}
                        tickLine={false}
                        tickMargin={10}
                        width={64}
                      />
                      <Tooltip
                        cursor={{
                          stroke: theme === "dark" ? "rgba(148, 163, 184, 0.35)" : "rgba(15, 23, 42, 0.15)",
                          strokeDasharray: "4 4",
                        }}
                        contentStyle={{
                          borderRadius: "16px",
                          border:
                            theme === "dark"
                              ? "1px solid rgba(51, 65, 85, 1)"
                              : "1px solid rgba(226, 232, 240, 1)",
                          backgroundColor: theme === "dark" ? "rgba(15, 23, 42, 0.96)" : "#ffffff",
                          color: theme === "dark" ? "#e2e8f0" : "#0f172a",
                          boxShadow:
                            theme === "dark"
                              ? "0 16px 36px -22px rgba(2, 6, 23, 0.9)"
                              : "0 16px 36px -22px rgba(15, 23, 42, 0.28)",
                        }}
                        itemStyle={{ color: theme === "dark" ? "#e2e8f0" : "#0f172a" }}
                        labelStyle={{ color: theme === "dark" ? "#94a3b8" : "#64748b", marginBottom: 8 }}
                        formatter={(value: number) => formatCurrency(value)}
                        labelFormatter={(value: number) => `Price: ${formatCurrency(value)}`}
                      />
                      <ReferenceLine
                        stroke={theme === "dark" ? "#cbd5e1" : "#0f172a"}
                        strokeDasharray="5 5"
                        x={simulationPayload.price}
                      />
                      <ReferenceLine
                        stroke={theme === "dark" ? "rgba(148, 163, 184, 0.25)" : "rgba(15, 23, 42, 0.18)"}
                        y={0}
                      />
                      <Area
                        dataKey="profit"
                        dot={false}
                        fill="url(#profitFill)"
                        fillOpacity={1}
                        isAnimationActive
                        name="Profit"
                        stroke="#2563eb"
                        strokeLinecap="round"
                        strokeWidth={3}
                        type="monotone"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </ChartFrame>
              </DashboardPanel>

              <InsightsPanel insights={insights} isPreview={!hasLiveResult} />
            </section>
          </section>
        </main>
      </div>
    </div>
  );
}

type DashboardPanelProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
};

type KpiIcon = "trend-up" | "spark" | "ratio";

function DashboardPanel({ eyebrow, title, description, children }: DashboardPanelProps) {
  return (
    <section className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-950/80 sm:p-6">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
          {eyebrow}
        </p>
        <h3 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-white">{title}</h3>
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{description}</p>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function ChartFrame({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 transition-all duration-200 dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
      <div className="mb-5">
        <h4 className="text-sm font-semibold text-slate-950 dark:text-white">{title}</h4>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{subtitle}</p>
      </div>
      <div className="h-80">{children}</div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: string;
  note: string;
  icon: KpiIcon;
}) {
  return (
    <article className="group rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-950/80 dark:hover:border-slate-700">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
            {value}
          </p>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition group-hover:border-slate-300 group-hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:group-hover:border-slate-700 dark:group-hover:bg-slate-800">
          <KpiIconGlyph icon={icon} />
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{note}</p>
    </article>
  );
}

function KpiIconGlyph({ icon }: { icon: KpiIcon }) {
  if (icon === "trend-up") {
    return (
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <path
          d="M4 16.5 9 11.5l4 4L20 8.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
        <path
          d="M14.5 8.5H20v5.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
      </svg>
    );
  }

  if (icon === "spark") {
    return (
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <path
          d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
      <path
        d="M5 7h14M5 17h14M9 7c2.2 2 2.2 8 0 10M15 7c-2.2 2-2.2 8 0 10"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

type SliderFieldProps = {
  label: string;
  helper: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

function SliderField({
  label,
  helper,
  min,
  max,
  step,
  value,
  display,
  onChange,
}: SliderFieldProps) {
  return (
    <div className="rounded-[20px] border border-slate-200 bg-slate-50 p-4 transition-all duration-200 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-950 dark:text-white">{label}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{helper}</p>
        </div>
        <div className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
          {display}
        </div>
      </div>

      <input
        className="mt-5 w-full transition-opacity duration-200 hover:opacity-90"
        max={max}
        min={min}
        onChange={onChange}
        step={step}
        type="range"
        value={value}
      />

      <input
        className="mt-4 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-950 outline-none transition-all duration-200 focus:border-slate-400 focus:shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-slate-500"
        max={max}
        min={min}
        onChange={onChange}
        step={step}
        type="number"
        value={value}
      />
    </div>
  );
}

type SelectFieldProps = {
  label: string;
  helper: string;
  value: ScenarioName;
  options: ScenarioConfig[];
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
};

function SelectField({ label, helper, value, options, onChange }: SelectFieldProps) {
  const selectedOption = options.find((option) => option.scenario === value);

  return (
    <div className="rounded-[20px] border border-slate-200 bg-slate-50 p-4 transition-all duration-200 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-950 dark:text-white">{label}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{helper}</p>
        </div>
        <div className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
          {selectedOption?.scenario ?? value}
        </div>
      </div>

      <select
        className="mt-5 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-950 outline-none transition-all duration-200 focus:border-slate-400 focus:shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-slate-500"
        onChange={onChange}
        value={value}
      >
        {options.map((option) => (
          <option key={option.scenario} value={option.scenario}>
            {option.scenario}
          </option>
        ))}
      </select>

      <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">
        {selectedOption?.description}
      </p>
    </div>
  );
}

function SidebarStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 transition-all duration-200 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700">
      <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-sm font-medium text-slate-950 dark:text-white">{value}</p>
    </div>
  );
}

function HeaderBadge({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-950/80">
      <p className="text-[11px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-sm font-medium text-slate-950 dark:text-white">{value}</p>
    </div>
  );
}

function CompactMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 transition-all duration-200 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700">
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <p className="text-sm font-semibold text-slate-950 dark:text-white">{value}</p>
    </div>
  );
}

function SnapshotRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 transition-all duration-200 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700">
      <p className="text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">{value}</p>
    </div>
  );
}

function InsightsPanel({ insights, isPreview }: { insights: string[]; isPreview: boolean }) {
  const hasInsights = insights.length > 0;

  return (
    <section className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-6 text-white shadow-sm transition-all duration-200 hover:shadow-md dark:border-slate-800 dark:from-slate-900 dark:via-slate-950 dark:to-black sm:p-7">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-[0.28em] text-sky-200/80">Insights</p>
        <h3 className="text-2xl font-semibold tracking-tight text-white">Scenario takeaways</h3>
        <p className="max-w-2xl text-sm leading-6 text-slate-300">
          Backend-generated guidance separated from the chart area for faster review.
        </p>
        {isPreview ? (
          <div className="mt-3 inline-flex w-fit items-center rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200">
            Showing sample insights until the first live run finishes
          </div>
        ) : null}
      </div>

      {hasInsights ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {insights.map((insight, index) => (
            <InsightCard key={`${index}-${insight}`} insight={insight} />
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 px-5 py-5 text-sm text-slate-300">
          Insights will appear here after the backend returns scenario analysis.
        </div>
      )}
    </section>
  );
}

function InsightCard({ insight }: { insight: string }) {
  const tone = getInsightTone(insight);
  const toneClasses =
    tone === "important"
      ? "border-amber-400/30 bg-amber-400/10"
      : tone === "positive"
        ? "border-emerald-400/30 bg-emerald-400/10"
        : "border-white/10 bg-white/5";
  const iconWrapClasses =
    tone === "important"
      ? "bg-amber-300/20 text-amber-200"
      : tone === "positive"
        ? "bg-emerald-300/20 text-emerald-200"
        : "bg-white/10 text-slate-200";

  return (
    <article className={`rounded-2xl border p-5 transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/10 hover:shadow-lg ${toneClasses}`}>
      <div className="flex items-start gap-4">
        <div className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${iconWrapClasses}`}>
          <InsightIcon tone={tone} />
        </div>
        <div>
          <p className="text-sm font-semibold text-white">
            {tone === "important" ? "Important signal" : tone === "positive" ? "Opportunity" : "Insight"}
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-200">{insight}</p>
        </div>
      </div>
    </article>
  );
}

function InsightIcon({ tone }: { tone: "important" | "positive" | "neutral" }) {
  if (tone === "important") {
    return (
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <path
          d="M12 9v4"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
        <path
          d="M12 16h.01"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
        <path
          d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
      </svg>
    );
  }

  if (tone === "positive") {
    return (
      <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
        <path
          d="M7 12.5 10.2 15.5 17 8.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
        />
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
      <path
        d="M12 7v5l3 3"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function PlaceholderNote({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-3 text-sm leading-6 text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
      {message}
    </div>
  );
}

function LoadingSpinner() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white dark:border-slate-500 dark:border-t-slate-950"
    />
  );
}

function AlertMessage({ message }: { message: string }) {
  return (
    <div
      className="mt-4 rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50 to-white px-4 py-4 shadow-sm transition-colors duration-200 dark:border-rose-900/70 dark:from-rose-950/40 dark:to-slate-950"
      role="alert"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/80 dark:text-rose-300">
          <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
            <path
              d="M12 8v5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
            <path
              d="M12 16.5h.01"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
            <path
              d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
          </svg>
        </div>
        <div>
          <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">Simulation unavailable</p>
          <p className="mt-1 text-sm leading-6 text-rose-700 dark:text-rose-300">{message}</p>
        </div>
      </div>
    </div>
  );
}
