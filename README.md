# SolarIQ: Solar Intelligence with Time Series Forecasting

**Forecast. Monitor. Optimise. Explain.**

SolarIQ turns raw solar plant telemetry into decisions. It replays a 1 MW plant day by day, compares what the plant produced with what it should have produced, forecasts the coming days and months, plans the battery, and shows what all of it means for the electricity bill. Every number on screen comes from the plant workbook or from a model trained on it.

![SolarIQ replaying a plant day](docs/screenshots/replay.gif)

▶ **[Watch the full walkthrough (MP4)](docs/screenshots/solariq-walkthrough.mp4)** · **Live demo:** https://alphacentauric-bi.vercel.app (the redesign goes live once this branch is merged into `main`)

---

## The problem

A commercial solar plant produces a lot of data and few answers. A typical 1 MW site records generation, demand, weather, four inverters, two irradiance sensors, a battery, grid meters and a time-of-use tariff every 15 minutes. That is more than 228,000 rows in six months.

Operators and owners still ask simple questions that the raw data does not answer directly:

| Question | Why it is hard today |
|---|---|
| Is the plant producing what it should right now? | "Expected output" depends on irradiance and temperature, not just on the clock. |
| Which inverter needs attention first? | Faults hide inside normal variation across four devices. |
| How much will we generate next week, and how sure are we? | A single forecast number without an error range is not usable for planning. |
| When should the battery charge and discharge? | The answer depends on solar, demand, tariff bands and battery limits together. |
| How much is solar actually saving us? | Export credit, self-consumption and time-of-use rates make the bill hard to read. |

## What SolarIQ does

SolarIQ answers those questions on one screen, using one consistent dataset.

1. **Live replay of the plant.** Press Play and the dashboard steps through the day in 15-minute intervals: power, energy flows, battery level, weather and events, exactly as recorded.
2. **Actual vs expected.** Measured AC output is compared with weather-conditioned expected output for the whole plant and for each inverter (XGBoost and Random Forest models).
3. **Inverter intelligence.** Each inverter shows DC input (V, A, kW), three-phase AC output, conversion efficiency, cabinet temperature, Isolation Forest anomaly flags and a robust performance trend.
4. **Forecasts with uncertainty.** Daily generation and demand forecasts from Seasonal Naive, SARIMAX, XGBoost, Holt-Winters and ETS, each with a holdout score and a prediction interval, plus a saved six-month outlook (ARIMA and Holt-Winters).
5. **Battery planning.** A mixed-integer linear programme plans the next day's charge and discharge against tariffs, limits and a minimum reserve, and reports the cost against doing nothing.
6. **Billing in plain terms.** Net bill = import cost at time-of-use rates − export credit. Saving = the bill the same load would have had without solar − the actual bill.

## The four main screens

### Overview: what is happening right now
A drawing of the plant shows energy moving between the solar field, the plant load, the battery and the grid, with live values. Around it: output now, solar energy so far today, battery state, weather (temperature, cloud, humidity, wind, irradiance), production vs demand vs expected, daily saving and an activity feed generated from the recorded events.

![Overview](docs/screenshots/overview.png)

### Production: is every part of the array performing?
Each 250 kW inverter block is coloured by its live output. Select one to see its actual vs expected output and an animated DC-to-AC conversion diagram. Daily and monthly energy, the best day on record, and all four irradiance components plus both pyranometers complete the view.

![Production](docs/screenshots/production.png)

### Battery: where is the stored energy going?
The large battery fills to the measured state of charge. Charge and discharge power, the minimum reserve, the next-day optimised plan, 198 days of battery throughput and daily peak inverter temperatures sit around it.

![Battery](docs/screenshots/battery.png)

### Billing: what does solar save?
Month-to-date saving, grid import and export, the net bill against the no-solar bill, savings by month, daily grid balance, the time-of-use tariff timeline (off-peak, standard, shoulder and peak bands), monthly statements and the economics of the battery plan.

![Billing](docs/screenshots/billing.png)

### Intelligence modules
Ten analysis modules sit behind the Intelligence menu: Operations, Decision Center, Generation forecast, Inverter intelligence, Revenue analytics, Grid management, Plant, Data, Model analytics and Alerts. The **Decision Center** answers ten operator questions directly ("Which inverter has a problem?", "When should I charge my battery?", "How reliable are the predictions?") and links each answer to its evidence.

| Decision Center | Generation forecast |
|---|---|
| ![Decision Center](docs/screenshots/decisions.png) | ![Generation forecast](docs/screenshots/generation.png) |

| Inverter intelligence | Model analytics |
|---|---|
| ![Inverter intelligence](docs/screenshots/inverter.png) | ![Model analytics](docs/screenshots/models.png) |

### Dark theme, tablet and mobile
The layout is redesigned for each screen size rather than shrunk. On phones a bottom tab bar replaces the top navigation.

| Dark | Tablet | Mobile |
|---|---|---|
| ![Dark overview](docs/screenshots/overview-dark.png) | ![Tablet](docs/screenshots/tablet-overview.png) | ![Mobile](docs/screenshots/mobile-overview.png) |
| ![Dark battery](docs/screenshots/battery-dark.png) | ![Tablet battery](docs/screenshots/tablet-battery.png) | ![Mobile battery](docs/screenshots/mobile-battery.png) |

---

## Ideology: the principles behind SolarIQ

**1. Every number must be traceable.** Nothing on screen is decorative. A value is either read from the workbook, computed from it with a stated formula, or produced by a named model with a published holdout score. Where the data does not exist (for example battery state of health), SolarIQ does not invent it.

**2. Compare with what *should* have happened, not just what did.** Raw kilowatts say little. SolarIQ always pairs output with an expectation (weather-conditioned expected power, a forecast band, a no-solar bill) so that a deviation is visible immediately.

**3. Uncertainty is part of the answer.** Forecasts carry prediction intervals and are scored against simple baselines like Seasonal Naive. A model that cannot beat a naive forecast is shown as such. The failure classifier is shown as *unavailable* because the data does not contain enough labelled failure days.

**4. Questions first, charts second.** The Decision Center starts from what an operator needs to decide and then shows the evidence, rather than leaving users to interpret a wall of charts.

**5. Time is the interface.** Solar is a daily cycle, so the dashboard is built around a replay. Scrubbing through the day makes cause and effect visible: irradiance rises, inverters ramp up, the battery charges, export begins and the peak tariff arrives.

**6. Advisory, not autonomous.** Battery schedules and recommendations are advice for a human operator. Site conditions should be confirmed before acting.

**7. Light enough to run anywhere.** Models train offline in Python. The dashboard is a single static page with the results embedded, so it loads instantly, works offline, needs no server or credentials and costs almost nothing to host.

---

## Data

The source is [`public/downloads/final-solar-workbook.xlsx`](public/downloads/final-solar-workbook.xlsx) for a 1 MW AC / 1.25 MWp DC plant in Pune, India, with a 500 kWh battery.

| Sheet | Rows | Used for |
|---|---:|---|
| generation | 19,008 | AC power, expected power, availability, performance ratio |
| demand | 19,008 | Plant demand, demand forecasts, no-solar bill |
| weather | 19,008 | GHI, POA, DNI, DHI, ambient and module temperature, humidity, wind, cloud, rain |
| irradiance | 38,016 | Two pyranometers (PYR-01, PYR-02) |
| inverter | 76,032 | Per-inverter AC/DC voltage and current, temperature, faults, downtime |
| grid | 19,008 | Import, export, curtailment, self-consumption |
| battery | 19,008 | State of charge, charge and discharge energy |
| tariff | 19,008 | Time-of-use import rate and export rate |

**Period:** 15 May to 28 November 2026, 15-minute intervals, 198 days.

**Important:** the workbook is **synthetic**. Its own *Data notes* sheet says it was generated by a physics-based simulator, with schemas that follow public solar datasets. The pipeline and dashboard are built to accept real plant telemetry in the same format, and real data should replace the simulated data before any operational decision.

### Headline results from the workbook

| Metric | Value |
|---|---:|
| Energy generated (198 days) | 1,051 MWh |
| Mean performance ratio | 83.6% |
| Bill without solar (same demand, time-of-use rates) | ₹1.23 Cr |
| Actual net bill (import cost − export credit) | ₹46.4 L |
| Saving from solar and battery | ₹76.2 L (62%) |
| Next-day battery plan vs no plan | ₹66,090 lower (39%) |
| Best generation model, 19-day holdout | Holt-Winters, MAE 363 kWh/day |

## Models and methods

| Task | Methods |
|---|---|
| Daily solar generation | Seasonal Naive, weekday-driven SARIMAX, lag-based XGBoost, Holt-Winters, ETS |
| Daily demand | Seasonal Naive, SARIMAX, XGBoost |
| Six-month outlook | ARIMA (generation), Holt-Winters (demand) |
| Inverter expected output | Random Forest and XGBoost regression on irradiance and module temperature |
| Inverter exceptions and trends | Isolation Forest anomaly scores, Huber robust regression for the performance trend |
| Inverter failure labels | XGBoost classifier, gated on enough labelled positive days. The workbook does not pass the gate, so it is reported as unavailable. |
| Battery dispatch | Mixed-integer linear programming over 96 intervals with tariff, limits and terminal reserve |

Daily models are evaluated on a separate 19-day calibration block and a chronological 19-day holdout (MAE, RMSE, WAPE, MASE, interval coverage). These short-lead scores do not prove six-month accuracy. Weather-driven forecasts would also need archived weather forecasts.

## Architecture

```
final-solar-workbook.xlsx
        │
        ├── scripts/data.py, scripts/train.py, scripts/dispatch.py ──► data/module-data.json   (models, daily history, replay days, dispatch plan)
        ├── scripts/studio_data.py ───────────────────────────────────► data/studio-data.json   (weather, demand, battery, inverter electricals, tariffs, bill)
        │
        └── scripts/build.py ──► public/index.html   (single static page with data embedded)
                                    ├── src/shell.html   layout and navigation
                                    ├── src/app.css      design system, light and dark themes
                                    ├── src/dashboard.html + src/modules.js   canvas charts and the 10 intelligence modules
                                    └── src/app.js       Overview, Production, Battery, Billing, replay engine, SVG charts and illustrations
```

- **No framework, no runtime dependencies.** The front end is vanilla JavaScript, SVG and CSS. Animations use CSS and the Web Animations and View Transitions browser APIs, and respect `prefers-reduced-motion`.
- **Accessible charts.** Every chart can be inspected by mouse, touch or keyboard (arrow keys), with tooltips and ARIA labels.
- **Tested:** 14 views × 5 viewport widths (360 to 1920 px) with no horizontal overflow and no console errors.

## Run locally

```sh
python3 -m http.server 8000 --directory public
```

Then open http://localhost:8000.

## Rebuild from the workbook

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/data.py          # prepare data
python scripts/train.py         # train and evaluate models
python scripts/studio_data.py   # weather, inverter, battery, tariff and bill data
python scripts/build.py         # build public/index.html
```

`data/six-month-baseline.json` holds the saved long-horizon run. Rebuilding the daily models does not refit it.

## Deployment

Vercel serves `public/` as a static site (`vercel.json`). No server, database or secrets are needed.

## Limitations and next steps

- Replace the synthetic workbook with real plant telemetry (SCADA or inverter API export in the same sheet format).
- Add archived weather forecasts so generation forecasts can use issued weather.
- Collect enough labelled failure days to enable the inverter failure classifier.
- Battery state of health and cell temperature are not in the dataset. Add them when a battery management system export is available.
- Live streaming ingestion would turn the replay into real-time monitoring.

## Author

Built by **Gayatri Samal** · [Alphacentauric](https://alphacentauric.com) · GitHub [@Gayatri2502](https://github.com/Gayatri2502)
