# Corrosion Prediction AI Demo — Build Prompt

## What I Need

Build a complete working demo of an AI-driven corrosion prediction system for an oil and gas pipeline. The demo has two pieces: a Python model that generates realistic data and trains a real ML model, and a React dashboard that visualizes everything interactively.

This is a product demo I will show to plant integrity managers and company heads. It needs to look professional, feel real, and tell a convincing story in under 5 minutes.

---

## Piece 1 — Python Model

### The Pipeline

Create a single straight pipeline called "Pipeline PL-1001" that is 1200 meters long. It carries wet gas with condensate in a sweet service (CO₂) environment. The pipe is 12-inch carbon steel API 5L X65, installed in 2015, with a nominal wall thickness of 12.7mm and a minimum allowable thickness of 5.0mm.

Place 12 inspection points along the pipeline with these geometries:

1. Inlet Straight (15m) — straight section, 6 o'clock position, elevation 0m
2. First Elbow (120m) — elbow, 6 o'clock, elevation -1.2m
3. Low Point Section (250m) — straight, 6 o'clock, elevation -3.5m (this is the lowest point where water accumulates)
4. Reducer 12-to-10 (350m) — reducer, 6 o'clock, elevation -2.0m
5. Post-Reducer (400m) — straight, 6 o'clock, elevation -1.5m
6. Second Elbow (500m) — elbow, 3 o'clock, elevation 0m
7. Tee Junction (600m) — tee, 6 o'clock, elevation 0.5m
8. Dead Leg Entry (620m) — dead leg, 6 o'clock, elevation 0.5m
9. Mid Straight (750m) — straight, 12 o'clock (top of pipe), elevation 1.0m
10. Third Elbow (900m) — elbow, 6 o'clock, elevation -0.5m
11. Weld Joint (1000m) — weld, 6 o'clock, elevation 0m
12. Outlet Straight (1150m) — straight, 6 o'clock, elevation 0.5m

### Synthetic DCS Data

Generate 2 years (104 weeks) of weekly process data with these variables:

- **Temperature (°C)**: Base around 65°C with seasonal variation (±10°C over the year), range 40-95°C
- **Pressure (bar)**: Base around 55 bar with slight seasonal variation, range 35-75 bar
- **Flow velocity (m/s)**: Base around 3.5 m/s with operational fluctuations, range 1.5-6.0 m/s
- **Water cut (%)**: Base around 15% with seasonal variation, range 5-40%
- **CO₂ partial pressure (bar)**: Base around 2.5 bar with variation, range 1.5-4.0 bar
- **pH**: Base around 5.2, inversely correlated with CO₂, range 4.5-6.0
- **Inhibitor injection rate (ppm)**: Normally around 18ppm

**Critical story element**: Create a "problem period" from week 40 to week 55 where the inhibitor injection rate drops to around 8ppm (simulating a supply issue or equipment malfunction). This is the key event that drives accelerated corrosion and makes the demo story compelling.

All variables should have realistic random noise and slight correlations between them (e.g., higher temperature correlates with higher CO₂ partial pressure).

### Physics-Based Corrosion Calculation

Calculate the "true" wall loss at each inspection point using a simplified corrosion model:

- Base corrosion rate depends on: temperature (higher = faster), CO₂ partial pressure (higher = faster), pH (lower = faster), flow velocity (moderate is worst — too low means water sits, too high means protective scale removal)
- Multiply by geometry factor: straight = 1.0x, elbow = 2.2x, tee = 1.8x, reducer = 1.6x, dead leg = 2.5x, weld = 1.4x
- Multiply by clock position factor: 6 o'clock (bottom) = 1.5x, 3 o'clock (side) = 1.1x, 12 o'clock (top) = 0.6x
- Multiply by elevation factor: lower elevation = more water accumulation = more corrosion
- Inhibitor reduces corrosion: at 18ppm protection is ~75%, at 8ppm protection drops to ~30%

The result should be that after 2 years:
- Most straight sections at 6 o'clock lose about 0.3-0.6mm
- Elbows lose about 0.6-1.2mm
- The dead leg loses 1.0-1.8mm (worst location)
- Top-of-pipe location (IP-009) loses only 0.1-0.2mm (best location)
- All locations show accelerated loss during the problem period (weeks 40-55)

Create inspection measurements at month 12 and month 24 with ±0.1mm measurement noise.

### Train an ML Model

Engineer features from the weekly DCS data:
- Quarterly statistics for each variable (mean, max, standard deviation)
- Cumulative hours where water cut exceeded 25%
- Cumulative hours where inhibitor was below 12ppm
- Temperature × CO₂ partial pressure interaction term
- Geometry type encoded numerically
- Clock position encoded numerically
- Elevation

Train an XGBoost (or similar gradient boosting) model to predict wall loss from these features. The model should be actually trained, not hardcoded.

Extract feature importances from the trained model — these become the explainability layer in the UI.

### Generate Prescriptions

For each inspection point, run the model with a counterfactual scenario: "What if inhibitor had been maintained at 20ppm throughout the entire period?" Compare the predicted wall loss under actual conditions vs the recommended conditions. Calculate:
- Current corrosion rate (mm/year)
- Recommended corrosion rate after intervention
- Months of additional safe operation gained
- A text recommendation appropriate to each geometry type

### Export as JSON

Package everything into a single JSON file that the React dashboard will consume:
- Pipeline metadata
- Inspection points with geometries, positions, and risk status
- Weekly DCS time series (all 7 variables, 104 weeks)
- Wall thickness history (nominal, measured at month 12, measured at month 24, predicted current)
- Model predictions for each point (predicted wall loss, corrosion rate, time to threshold, risk level, confidence interval)
- Feature importances for each point (what drove the prediction)
- Prescriptive recommendations for each point (action, expected outcome, cost estimate, time gained)

---

## Piece 2 — React Dashboard

### Overall Design

Dark theme with a modern industrial aesthetic. Think control room meets modern SaaS dashboard. Dark background (#0a0f1a or similar deep navy/black), with accent colors: green for safe, amber/yellow for watch, orange for warning, red for critical, and a blue accent for interactive elements.

Clean, readable typography. No clutter. Every element has a purpose. Smooth transitions when switching between inspection points.

The dashboard should be a single-page application with all panels visible. No tabs or hidden sections — the plant manager should see everything at a glance.

### Layout

**Top Bar**: Pipeline name ("Pipeline PL-1001"), service type ("Sweet Service — CO₂"), overall health score (e.g., "Plant Health: 72%"), and the current date.

**Pipeline Visualization (full width, top section)**: A horizontal schematic representation of the pipeline running left to right. Show the pipeline as a thick horizontal line/tube. Place the 12 inspection points as circles/dots along the pipeline at their proportional distances. Each dot is color-coded by risk status (green/yellow/orange/red). Show small geometry icons or labels near each point (elbow symbol, "TEE", "DL" for dead leg, etc.). The selected point should be highlighted with a glow or ring effect. Clicking any point selects it and updates all panels below.

**Below the pipeline, arrange four panels in a 2x2 grid:**

**Panel 1 — Wall Thickness Trend (top-left)**: A line chart for the selected inspection point showing:
- A horizontal dashed line at the top for nominal thickness (12.7mm)
- Measured thickness at month 12 and month 24 as solid dots
- The model's predicted thickness as a smooth curve between and beyond the measurements
- A projected future trend line (dashed) showing where the thickness is heading
- A red horizontal dashed line at 5.0mm for minimum allowable thickness
- The area between the projected curve and the red line visually represents "remaining safe life"
- Label the time-to-threshold clearly: "Est. time to threshold: X months"

**Panel 2 — Process Conditions (top-right)**: Small sparkline-style charts for each of the 7 DCS variables over the 104-week period. Each variable on its own row with the variable name and current value. The problem period (weeks 40-55) should be highlighted with a subtle red/orange shaded band across all charts so the viewer immediately sees "something happened here." The inhibitor chart should clearly show the dip during this period.

**Panel 3 — Explainability / Why This Prediction (bottom-left)**: A horizontal bar chart showing the contribution of each factor to the predicted corrosion at this location. Factors include: Geometry Effect, Inhibitor Deficit, Water Cut Exposure, Temperature Impact, CO₂ Exposure, pH Effect, Elevation/Water Accumulation. The bars should be colored by whether they increase or decrease risk. This panel should change for each inspection point — for the dead leg, geometry dominates; for an elbow during the problem period, inhibitor deficit dominates; for the top-of-pipe location, everything is low.

**Panel 4 — Prescription / Recommended Action (bottom-right)**: A card-style panel showing:
- Current status: predicted corrosion rate, risk level, estimated time to threshold
- Recommended action: a clear text instruction (e.g., "Increase inhibitor injection to 22ppm at injection point IP-03")
- Expected outcome: predicted corrosion rate after intervention, new time to threshold
- A simple before/after comparison (current rate vs recommended rate) as a visual metric
- Estimated monthly cost of the intervention
- If the location is already safe (green), show "No action required — continue monitoring"

### Interactions

- Clicking any inspection point on the pipeline updates all four panels with that point's data
- The pipeline visualization should show a brief animation or transition when switching points
- Hovering over the pipeline dots should show a tooltip with the point name and current risk status
- The wall thickness chart should animate when the data changes
- The overall health score in the top bar should reflect the current state of all 12 points

### Data

Embed the JSON data from the Python model directly into the React component (or generate realistic hardcoded data that matches the patterns described above if building the UI independently). The data must be consistent — the dead leg should be the worst point, top-of-pipe should be the best, elbows should be moderate-to-high, and straight sections should be mostly safe.

### What Makes It Convincing

When I click the dead leg (point 8), it should light up red. The explanation should show geometry as the dominant factor. The prescription should say something about installing a secondary injection point or increasing pigging frequency.

When I click an elbow (point 2), the wall thickness chart should show accelerated loss during weeks 40-55. The process conditions panel should clearly show the inhibitor dip. The explanation should highlight inhibitor deficit. The prescription should recommend maintaining inhibitor above 15ppm.

When I click the top-of-pipe straight section (point 9), everything should be green and calm. The explanation shows low risk across all factors. The prescription says "No action required."

This contrast between points tells the whole product story.

---

## Important Notes

- The Python model and React dashboard should work independently but tell the same story
- The React dashboard should be a single .jsx file that works as an artifact
- Make the UI polished enough to show in a boardroom presentation
- All numbers should be realistic for oil and gas operations (don't show absurd corrosion rates or pressures)
- The demo should be self-contained — no external API calls or data fetching needed
- Include brief tooltips or labels so a non-technical viewer understands what they're looking at
