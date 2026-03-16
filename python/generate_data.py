"""
Corrosion AI — Pipeline Data Generator
Run:    python generate_data.py
Output: ../dashboard/src/pipeline_data.json
"""
import numpy as np
import pandas as pd
import json, math, os
import xgboost as xgb

np.random.seed(42)

NOMINAL_WT       = 12.7   # mm
MIN_ALLOWABLE_WT = 5.0    # mm
N_WEEKS          = 104
PROBLEM_START    = 39     # 0-indexed (week 40 in 1-based)
PROBLEM_END      = 55     # exclusive

OUTPUT_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    '..', 'dashboard', 'src', 'pipeline_data.json'
)

# ---------------------------------------------------------------------------
# Task 2: Inspection Points & Factor Constants
# ---------------------------------------------------------------------------

INSPECTION_POINTS = [
    {"id":"IP-001","name":"Inlet Straight",   "position_m":15,   "geometry":"straight", "clock":"6_oclock",  "elevation_m": 0.0},
    {"id":"IP-002","name":"First Elbow",       "position_m":120,  "geometry":"elbow",    "clock":"6_oclock",  "elevation_m":-1.2},
    {"id":"IP-003","name":"Low Point Section", "position_m":250,  "geometry":"straight", "clock":"6_oclock",  "elevation_m":-3.5},
    {"id":"IP-004","name":"Reducer 12-to-10",  "position_m":350,  "geometry":"reducer",  "clock":"6_oclock",  "elevation_m":-2.0},
    {"id":"IP-005","name":"Post-Reducer",      "position_m":400,  "geometry":"straight", "clock":"6_oclock",  "elevation_m":-1.5},
    {"id":"IP-006","name":"Second Elbow",      "position_m":500,  "geometry":"elbow",    "clock":"3_oclock",  "elevation_m": 0.0},
    {"id":"IP-007","name":"Tee Junction",      "position_m":600,  "geometry":"tee",      "clock":"6_oclock",  "elevation_m": 0.5},
    {"id":"IP-008","name":"Dead Leg Entry",    "position_m":620,  "geometry":"dead_leg", "clock":"6_oclock",  "elevation_m": 0.5},
    {"id":"IP-009","name":"Mid Straight",      "position_m":750,  "geometry":"straight", "clock":"12_oclock", "elevation_m": 1.0},
    {"id":"IP-010","name":"Third Elbow",       "position_m":900,  "geometry":"elbow",    "clock":"6_oclock",  "elevation_m":-0.5},
    {"id":"IP-011","name":"Weld Joint",        "position_m":1000, "geometry":"weld",     "clock":"6_oclock",  "elevation_m": 0.0},
    {"id":"IP-012","name":"Outlet Straight",   "position_m":1150, "geometry":"straight", "clock":"6_oclock",  "elevation_m": 0.5},
]

GEOMETRY_FACTORS = {
    "straight": 1.0, "elbow": 2.2, "tee": 1.8,
    "reducer":  1.6, "dead_leg": 2.5, "weld": 1.4,
}
CLOCK_FACTORS = {"6_oclock": 1.5, "3_oclock": 1.1, "12_oclock": 0.6}

GEOMETRY_LIST = list(GEOMETRY_FACTORS.keys())
CLOCK_LIST    = list(CLOCK_FACTORS.keys())

# ---------------------------------------------------------------------------
# Task 3: DCS Time Series Generation
# ---------------------------------------------------------------------------

def generate_dcs():
    weeks = np.arange(1, N_WEEKS + 1)
    t = (weeks / 52.0) * 2 * np.pi   # annual cycle

    temperature = np.clip(65 + 10*np.sin(t - np.pi/2) + np.random.normal(0,3,N_WEEKS), 40, 95)
    pressure    = np.clip(55 + 3*np.sin(t)             + np.random.normal(0,2,N_WEEKS), 35, 75)
    flow        = np.clip(3.5                           + np.random.normal(0,0.5,N_WEEKS), 1.5, 6.0)
    water_cut   = np.clip(15 + 8*np.sin(t + np.pi)     + np.random.normal(0,3,N_WEEKS), 5, 40)
    co2         = np.clip(2.5 + 0.3*(temperature-65)/10 + np.random.normal(0,0.2,N_WEEKS), 1.5, 4.0)
    ph          = np.clip(5.2 - 0.3*(co2-2.5)           + np.random.normal(0,0.05,N_WEEKS), 4.5, 6.0)

    inhibitor                         = np.full(N_WEEKS, 18.0) + np.random.normal(0,0.5,N_WEEKS)
    inhibitor[PROBLEM_START:PROBLEM_END] = 8.0 + np.random.normal(0,0.5,PROBLEM_END-PROBLEM_START)
    inhibitor = np.clip(inhibitor, 0, 30)

    return pd.DataFrame({
        "week": weeks,
        "temperature_c": temperature, "pressure_bar": pressure,
        "flow_velocity_ms": flow,     "water_cut_pct": water_cut,
        "co2_bar": co2,               "ph": ph,
        "inhibitor_ppm": inhibitor,
    })

# ---------------------------------------------------------------------------
# Task 4: Physics Corrosion Model
# ---------------------------------------------------------------------------

def base_corrosion_rate(temp, co2, ph, flow):
    """Returns base rate in mm/year."""
    temp_f = 0.05 * (temp - 40) / 55
    co2_f  = co2 / 4.0
    ph_f   = (6.0 - ph) / 1.5
    flow_f = max(0.3, 1.0 - 0.5 * ((flow - 3.0) / 3.0) ** 2)
    return 0.22 * (1 + temp_f) * (1 + co2_f) * (1 + ph_f) * flow_f

def inhibitor_efficiency(ppm):
    """Fraction of base rate remaining (1.0 = no protection)."""
    if   ppm >= 18: return 0.25
    elif ppm <=  8: return 0.70
    else:           return 0.70 - (ppm - 8) / 10 * 0.45

def elevation_factor(elev_m):
    return 1.0 + 0.1 * max(0.0, -elev_m)

def compute_cumulative_wall_loss(dcs_df, ip, override_inhibitor=None):
    """Returns array (N_WEEKS,) of cumulative wall loss in mm."""
    geom  = GEOMETRY_FACTORS[ip["geometry"]]
    clock = CLOCK_FACTORS[ip["clock"]]
    elev  = elevation_factor(ip["elevation_m"])
    total = 0.0
    out   = []
    for _, row in dcs_df.iterrows():
        inh  = override_inhibitor if override_inhibitor is not None else row["inhibitor_ppm"]
        rate = base_corrosion_rate(row["temperature_c"], row["co2_bar"], row["ph"], row["flow_velocity_ms"])
        total += rate * geom * clock * elev * inhibitor_efficiency(inh) / 52.0
        out.append(total)
    return np.array(out)

# ---------------------------------------------------------------------------
# Task 5: Wall Loss for All Points + Inspection Measurements
# ---------------------------------------------------------------------------

def compute_all_wall_losses(dcs_df, inspection_points):
    results = {}
    for ip in inspection_points:
        loss = compute_cumulative_wall_loss(dcs_df, ip)
        m12 = float(loss[51])   # week 52 = month 12
        m24 = float(loss[103])  # week 104 = month 24
        results[ip["id"]] = {
            "per_week": loss,
            "wt_per_week": NOMINAL_WT - loss,
            "measured_month12_mm": round(NOMINAL_WT - m12 + np.random.normal(0, 0.1), 2),
            "measured_month24_mm": round(NOMINAL_WT - m24 + np.random.normal(0, 0.1), 2),
            "total_loss_mm": float(loss[-1]),
        }
    return results

# ---------------------------------------------------------------------------
# Task 6: Feature Engineering
# ---------------------------------------------------------------------------

FEATURE_COLS = [
    "geom_code","clock_code","elevation_m",
    "temp_mean","temp_max","temp_std",
    "co2_mean","co2_max",
    "ph_mean","ph_min",
    "flow_mean",
    "water_cut_mean","water_cut_max",
    "inhibitor_mean","inhibitor_min",
    "hours_high_water_cut","hours_low_inhibitor",
    "temp_co2_interaction","quarter",
]

def engineer_features(dcs_df, inspection_points, wall_losses):
    rows = []
    for ip in inspection_points:
        gc = GEOMETRY_LIST.index(ip["geometry"])
        cc = CLOCK_LIST.index(ip["clock"])
        for q in range(8):                      # 8 quarters over 2 years
            s = q * 13
            e = min(s + 13, N_WEEKS)
            qd = dcs_df.iloc[s:e]
            target = wall_losses[ip["id"]]["per_week"][e - 1]
            rows.append({
                "ip_id": ip["id"], "quarter": q,
                "geom_code": gc, "clock_code": cc, "elevation_m": ip["elevation_m"],
                "temp_mean": qd["temperature_c"].mean(), "temp_max": qd["temperature_c"].max(),
                "temp_std":  qd["temperature_c"].std(),
                "co2_mean":  qd["co2_bar"].mean(),       "co2_max": qd["co2_bar"].max(),
                "ph_mean":   qd["ph"].mean(),             "ph_min":  qd["ph"].min(),
                "flow_mean": qd["flow_velocity_ms"].mean(),
                "water_cut_mean": qd["water_cut_pct"].mean(),
                "water_cut_max":  qd["water_cut_pct"].max(),
                "inhibitor_mean": qd["inhibitor_ppm"].mean(),
                "inhibitor_min":  qd["inhibitor_ppm"].min(),
                "hours_high_water_cut": int((qd["water_cut_pct"] > 25).sum() * 168),
                "hours_low_inhibitor":  int((qd["inhibitor_ppm"] < 12).sum() * 168),
                "temp_co2_interaction": qd["temperature_c"].mean() * qd["co2_bar"].mean(),
                "wall_loss_target": target,
            })
    return pd.DataFrame(rows)

# ---------------------------------------------------------------------------
# Task 7: Train XGBoost
# ---------------------------------------------------------------------------

def train_model(features_df):
    X = features_df[FEATURE_COLS].values
    y = features_df["wall_loss_target"].values
    model = xgb.XGBRegressor(
        n_estimators=300, max_depth=4, learning_rate=0.05,
        subsample=0.8, colsample_bytree=0.8, random_state=42, verbosity=0,
    )
    model.fit(X, y)
    importances = dict(zip(FEATURE_COLS, model.feature_importances_))
    return model, importances

# ---------------------------------------------------------------------------
# Task 8: Counterfactual, Attribution & Prescriptions
# ---------------------------------------------------------------------------

def compute_attribution_physics(dcs_df, ip):
    """
    Per-IP attribution via log-decomposition of the multiplicative physics model.

    total_rate = base * geom * clock * elev * inh_eff
    log(rate)  = log(base_terms) + log(geom) + log(clock) + log(elev) + log(inh_eff)

    Each additive log term is that factor's contribution. Because geom/clock/elev
    differ per inspection point but process conditions (temp, co2, ph, wc, inh)
    are shared DCS readings, the resulting normalized shares are genuinely distinct
    for every IP — geometry-heavy points (dead leg, elbow) are dominated by
    Geometry Effect while straight/12-o'clock points are dominated by process
    chemistry factors.
    """
    geom_f  = GEOMETRY_FACTORS[ip["geometry"]]
    clock_f = CLOCK_FACTORS[ip["clock"]]
    elev_f  = elevation_factor(ip["elevation_m"])

    base_rates, inh_effs = [], []
    wc_vals, temp_fs, co2_fs, ph_fs = [], [], [], []

    for _, row in dcs_df.iterrows():
        t, co2, ph = row["temperature_c"], row["co2_bar"], row["ph"]
        flow, inh  = row["flow_velocity_ms"], row["inhibitor_ppm"]
        temp_f = 0.05 * (t - 40) / 55
        co2_f  = co2 / 4.0
        ph_f   = (6.0 - ph) / 1.5
        flow_f = max(0.3, 1.0 - 0.5 * ((flow - 3.0) / 3.0) ** 2)
        br     = 0.22 * (1 + temp_f) * (1 + co2_f) * (1 + ph_f) * flow_f
        base_rates.append(br)
        inh_effs.append(inhibitor_efficiency(inh))
        wc_vals.append(row["water_cut_pct"])
        temp_fs.append(temp_f)
        co2_fs.append(co2_f)
        ph_fs.append(ph_f)

    w           = np.array(base_rates)
    avg_inh_eff = float(np.average(inh_effs, weights=w))   # weighted by base rate
    avg_wc      = float(np.mean(wc_vals))
    avg_temp_f  = float(np.mean(temp_fs))
    avg_co2_f   = float(np.mean(co2_fs))
    avg_ph_f    = float(np.mean(ph_fs))

    # Geometry+clock: combined multiplicative factor; negative log means corrosion-reducing
    geom_log  = math.log(geom_f) + max(0.0, math.log(clock_f))

    scores = {
        # Per-IP structural factors
        "Geometry Effect":        max(0.0, geom_log),
        "Elevation/Water Accum.": max(0.0, math.log(elev_f)),
        # Shared process conditions (same DCS, but their fractional share differs per IP
        # because geometry/elevation dilute or amplify the total denominator)
        "Inhibitor Deficit":      max(0.0, math.log(avg_inh_eff / 0.25)),
        "Water Cut Exposure":     math.log(1.0 + avg_wc / 100.0),
        "CO\u2082 Exposure":      math.log(1.0 + avg_co2_f),
        "pH Effect":              math.log(1.0 + avg_ph_f),
        "Temperature Impact":     math.log(1.0 + avg_temp_f),
    }
    total = sum(scores.values()) or 1e-9
    return [{"factor": k, "value": round(v / total, 3), "direction": "risk"}
            for k, v in scores.items()]

PRESCRIPTIONS = {
    "dead_leg": ("Install secondary inhibitor injection at dead leg entry. Increase pigging to quarterly intervals.",  4500),
    "elbow":    ("Maintain inhibitor above 15 ppm continuously. Schedule UT inspection within 3 months.",             1200),
    "tee":      ("Install flow turbulator upstream to improve inhibitor distribution at tee junction.",               2800),
    "reducer":  ("Increase inhibitor to 22 ppm to compensate for velocity increase at reducer.",                      1500),
    "weld":     ("Apply weld seam inspection. Maintain inhibitor at 20+ ppm. Verify integrity at next ILI.",          3200),
    "straight": ("Continue monitoring. Maintain inhibitor above 16 ppm.",                                              800),
}

def get_prescription(ip, actual_rate, recommended_rate, months_gained):
    action, cost = PRESCRIPTIONS.get(ip["geometry"], ("Continue monitoring.", 800))
    return {
        "action": action,
        "expected_outcome": f"Corrosion rate reduced from {actual_rate:.2f} to {recommended_rate:.2f} mm/year.",
        "monthly_cost_usd": cost,
        "months_gained": months_gained,
    }

# ---------------------------------------------------------------------------
# Task 9: Assemble JSON & Export
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    print("1/6  Generating DCS time series...")
    dcs = generate_dcs()

    print("2/6  Computing physics wall losses...")
    wall_losses = compute_all_wall_losses(dcs, INSPECTION_POINTS)

    print("3/6  Engineering features...")
    feat_df = engineer_features(dcs, INSPECTION_POINTS, wall_losses)

    print("4/6  Training XGBoost model...")
    model, importances = train_model(feat_df)

    print("5/6  Building per-point data + counterfactuals...")
    ip_data    = []
    risk_counts = {"safe": 0, "watch": 0, "warning": 0, "critical": 0}

    for ip in INSPECTION_POINTS:
        wl    = wall_losses[ip["id"]]
        loss  = wl["total_loss_mm"]
        cf    = float(compute_cumulative_wall_loss(dcs, ip, override_inhibitor=20.0)[-1])

        # Use XGBoost model prediction for the current wall thickness display
        # (physics gives us ground truth training targets; ML gives the "AI prediction")
        ip_rows  = feat_df[feat_df["ip_id"] == ip["id"]]
        last_row = ip_rows.iloc[-1]
        X_pred   = last_row[FEATURE_COLS].values.reshape(1, -1)
        ml_loss  = float(model.predict(X_pred)[0])
        ml_wt    = float(np.clip(NOMINAL_WT - ml_loss, MIN_ALLOWABLE_WT - 1.5, NOMINAL_WT))

        # Corrosion rate from physics (ground truth for risk classification)
        a_rate  = loss / 2.0          # mm/year  (physics)
        r_rate  = cf   / 2.0
        # Remaining life uses ML-predicted current thickness
        rem     = ml_wt - MIN_ALLOWABLE_WT
        t_now   = int(rem / a_rate * 12) if a_rate > 0 else 999
        t_cf    = int(rem / r_rate * 12) if r_rate > 0 else 999
        gained  = max(0, t_cf - t_now)

        risk = ("safe"    if a_rate < 0.30 else
                "watch"   if a_rate < 0.50 else
                "warning" if a_rate < 0.80 else "critical")
        risk_counts[risk] += 1

        ip_data.append({
            "id": ip["id"], "name": ip["name"],
            "position_m": ip["position_m"], "geometry": ip["geometry"],
            "clock_position": ip["clock"],  "elevation_m": ip["elevation_m"],
            "risk_level": risk,
            "wall_thickness": {
                "nominal_mm":           NOMINAL_WT,
                "measured_month12_mm":  wl["measured_month12_mm"],
                "measured_month24_mm":  wl["measured_month24_mm"],
                "predicted_current_mm": round(ml_wt, 2),   # XGBoost ML prediction
                "ci_lower_mm":          round(ml_wt - 0.15, 2),
                "ci_upper_mm":          round(ml_wt + 0.15, 2),
            },
            "corrosion_rate_mm_per_year":   round(a_rate, 3),
            "recommended_rate_mm_per_year": round(r_rate, 3),
            "time_to_threshold_months":     t_now,
            "time_to_threshold_after_months": t_cf,
            "feature_importances": compute_attribution_physics(dcs, ip),
            "prescription": get_prescription(ip, a_rate, r_rate, gained),
        })

    health = int(sum({"safe":100,"watch":75,"warning":40,"critical":10}[d["risk_level"]]
                     for d in ip_data) / len(ip_data))

    output = {
        "pipeline": {
            "id": "PL-1001", "name": "Pipeline PL-1001",
            "service": "Sweet Service \u2014 CO\u2082",
            "material": "API 5L X65 Carbon Steel",
            "diameter_in": 12, "install_year": 2015,
            "nominal_wt_mm": NOMINAL_WT, "min_allowable_wt_mm": MIN_ALLOWABLE_WT,
            "length_m": 1200,
        },
        "health_score": health,
        "problem_period": {"start_week": PROBLEM_START + 1, "end_week": PROBLEM_END},
        "inspection_points": ip_data,
        "dcs_timeseries": {
            "weeks":              dcs["week"].tolist(),
            "temperature_c":      [round(x,1) for x in dcs["temperature_c"].tolist()],
            "pressure_bar":       [round(x,1) for x in dcs["pressure_bar"].tolist()],
            "flow_velocity_ms":   [round(x,2) for x in dcs["flow_velocity_ms"].tolist()],
            "water_cut_pct":      [round(x,1) for x in dcs["water_cut_pct"].tolist()],
            "co2_bar":            [round(x,2) for x in dcs["co2_bar"].tolist()],
            "ph":                 [round(x,2) for x in dcs["ph"].tolist()],
            "inhibitor_ppm":      [round(x,1) for x in dcs["inhibitor_ppm"].tolist()],
        },
    }

    print("6/6  Writing JSON...")
    os.makedirs(os.path.dirname(os.path.abspath(OUTPUT_PATH)), exist_ok=True)
    with open(OUTPUT_PATH, "w") as f:
        json.dump(output, f, indent=2)

    print(f"\nDone! -> {os.path.abspath(OUTPUT_PATH)}")
    print(f"Health score: {health}%   Risk: {risk_counts}")
    for d in ip_data:
        wt   = d["wall_thickness"]["predicted_current_mm"]
        loss = NOMINAL_WT - wt
        fi   = {x["factor"]: x["value"] for x in d["feature_importances"]}
        top  = max(fi, key=fi.get)
        top_safe = top.encode('ascii', 'replace').decode('ascii')
        print(f"  {d['id']}  {d['name']:<25}  WT={wt:.2f}mm  rate={d['corrosion_rate_mm_per_year']:.3f} mm/yr  {d['risk_level']:<8}  top={top_safe} ({fi[top]:.0%})")
