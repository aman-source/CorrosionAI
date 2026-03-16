# Corrosion AI Demo — Design Document
Date: 2026-03-03

## Overview

A two-piece product demo for oil and gas plant integrity managers:
1. **Python backend** — generates synthetic DCS data, runs physics-based corrosion model, trains XGBoost, exports `pipeline_data.json`
2. **React/D3 frontend** — Vite app, consumes the JSON, renders an interactive dark-theme dashboard

The two pieces are built independently and stitched by copying `pipeline_data.json` into `dashboard/src/`.

---

## Project Structure

```
Corrosion AI/
├── python/
│   ├── generate_data.py
│   ├── requirements.txt
│   └── README.md
└── dashboard/
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── pipeline_data.json          ← written by Python script
        ├── components/
        │   ├── TopBar.jsx
        │   ├── PipelineSchematic.jsx   ← D3 SVG
        │   ├── WallThicknessChart.jsx  ← D3 line chart
        │   ├── ProcessConditions.jsx   ← D3 sparklines
        │   ├── ExplainabilityChart.jsx ← D3 horizontal bar chart
        │   └── PrescriptionCard.jsx    ← styled div, no D3
        └── hooks/
            └── useD3.js
```

---

## Python Backend Design

### Script flow (`generate_data.py`)

1. **DCS data generation** — 104 weeks × 7 variables
   - Temperature: base 65°C, seasonal sine ±10°C, range 40–95°C
   - Pressure: base 55 bar, range 35–75 bar
   - Flow velocity: base 3.5 m/s, range 1.5–6.0 m/s
   - Water cut: base 15%, range 5–40%
   - CO₂ partial pressure: base 2.5 bar, range 1.5–4.0 bar
   - pH: inversely correlated with CO₂, base 5.2, range 4.5–6.0
   - Inhibitor: normally ~18ppm; **weeks 40–55 drops to ~8ppm**

2. **Physics corrosion model** — per inspection point, per week:
   ```
   rate = base_rate(T, CO2, pH, velocity)
          × geometry_factor
          × clock_factor
          × elevation_factor
          × inhibitor_efficiency(ppm)
   ```
   Factors: straight=1.0, elbow=2.2, tee=1.8, reducer=1.6, dead_leg=2.5, weld=1.4
   Clock: 6 o'clock=1.5, 3 o'clock=1.1, 12 o'clock=0.6
   Inhibitor: 18ppm→75% protection, 8ppm→30% protection

3. **Inspection measurements** — month 12 and month 24, with ±0.1mm gaussian noise

4. **Feature engineering** — quarterly windows:
   - mean/max/std per variable
   - cumulative hours water_cut > 25%
   - cumulative hours inhibitor < 12ppm
   - temperature × CO₂ interaction
   - geometry, clock position, elevation as numeric encodings

5. **XGBoost training** — `XGBRegressor` on engineered features → wall_loss target

6. **Counterfactual** — re-predict with inhibitor=20ppm throughout; compute delta (months gained)

7. **JSON export** — writes `../dashboard/src/pipeline_data.json`

### Expected outcomes after 2 years
- Straight sections @ 6 o'clock: ~0.3–0.6mm loss
- Elbows: ~0.6–1.2mm loss
- Dead leg (IP-008): ~1.0–1.8mm loss (worst)
- Top-of-pipe straight (IP-009): ~0.1–0.2mm loss (best)

---

## React/D3 Frontend Design

### Technology
- Vite + React 18
- D3 v7 (all charts and pipeline SVG)
- No charting library — pure D3
- Tailwind CSS for layout/typography

### State
Single `selectedPoint` state in `App.jsx` (default: IP-001). Flows down as props to all four panels.

### `useD3` hook
```js
// hooks/useD3.js
export function useD3(renderFn, deps) {
  const ref = useRef();
  useEffect(() => {
    renderFn(d3.select(ref.current));
    return () => d3.select(ref.current).selectAll('*').remove();
  }, deps);
  return ref;
}
```

### Components

| Component | D3 technique | Key visual |
|---|---|---|
| `PipelineSchematic` | SVG path + circles + custom symbols | Horizontal pipe, 12 colored dots, glow on selected |
| `WallThicknessChart` | Line + area + horizontal rules | Animated path transition on point change |
| `ProcessConditions` | 7 stacked sparklines | Red band over weeks 40–55, inhibitor dip visible |
| `ExplainabilityChart` | Horizontal bar chart | Animated bar widths on point change |
| `PrescriptionCard` | Styled React div | Before/after rate comparison |

### Color system
```
Safe:     #22c55e
Watch:    #eab308
Warning:  #f97316
Critical: #ef4444
Accent:   #3b82f6
Background: #0a0f1a
Surface:  #111827
Border:   #1f2937
```

### Layout
```
┌─────────────────────────────────────────┐
│ TopBar: name · service · health · date  │
├─────────────────────────────────────────┤
│        PipelineSchematic (full width)   │
├──────────────────┬──────────────────────┤
│ WallThickness    │ ProcessConditions    │
│ Chart            │ (7 sparklines)       │
├──────────────────┼──────────────────────┤
│ Explainability   │ PrescriptionCard     │
│ Chart            │                      │
└──────────────────┴──────────────────────┘
```

---

## Integration (Stitch Step)

After both pieces are built independently:
1. Run `python generate_data.py` from the `python/` folder
2. The script writes `pipeline_data.json` directly into `dashboard/src/`
3. `cd dashboard && npm run dev` — dashboard loads live data

The frontend has its own seed data constants for development so it works before the Python script runs.

---

## Key Demo Moments

| Click | Expected behavior |
|---|---|
| IP-008 Dead Leg | Red, geometry dominates explanation, prescription: secondary injection or pigging |
| IP-002 Elbow | Accelerated loss during weeks 40–55 visible in wall chart, inhibitor dip in sparklines |
| IP-009 Top-of-pipe | All green, low bars in explanation, "No action required" in prescription |
