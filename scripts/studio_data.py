"""Extract the extra workbook telemetry used by the studio views into data/studio-data.json.

Replay days: the last three workbook days at 15-minute cadence.
History: daily weather and inverter aggregates for every workbook day.
"""
from pathlib import Path
import json
import pandas as pd

root = Path(__file__).resolve().parents[1]
source = root / 'public/downloads/final-solar-workbook.xlsx'
zone = 'Asia/Kolkata'

def load(w, name):
    df = w.parse(name)
    df['timestamp'] = pd.to_datetime(df.timestamp, utc=True).dt.tz_convert(zone)
    df['date'] = df.timestamp.dt.strftime('%Y-%m-%d')
    return df

with pd.ExcelFile(source) as w:
    gen, dem, grid, wea, inv, irr, tar, bat = (load(w, k) for k in
        ('generation', 'demand', 'grid', 'weather', 'inverter', 'irradiance', 'tariff', 'battery'))

days = sorted(gen.date.unique())[-3:]
r = lambda s, n=2: [round(float(v), n) for v in s.fillna(0)]
replay = {}
for d in days:
    g, m, gr, we, t, b = (f[f.date == d].reset_index(drop=True) for f in (gen, dem, grid, wea, tar, bat))
    ir = irr[irr.date == d].pivot(index='timestamp', columns='device', values='irradiance_w_m2')
    iv = inv[inv.date == d]
    devices = {}
    for dev, x in iv.groupby('device'):
        x = x.reset_index(drop=True)
        devices[dev] = {k: r(x[k]) for k in ('dc_voltage', 'dc_current', 'ac_voltage', 'ac_current', 'temperature_c', 'module_c', 'availability_pct')}
        devices[dev]['operating_hours'] = round(float(x.operating_hours.sum()), 1)
    replay[d] = {
        'demand_kw': r(m.demand_kwh * 4), 'import_kw': r(gr.import_kwh * 4), 'export_kw': r(gr.export_kwh * 4),
        'self_kw': r(gr.self_consumed_kwh * 4), 'curtail_kw': r(gr.curtailment_kwh * 4),
        'charge_kw': r(b.charge_kwh * 4), 'discharge_kw': r(b.discharge_kwh * 4),
        'import_rate': r(t.import_rate), 'export_rate': r(t.export_rate),
        'weather': {k: r(we[k], 1) for k in ('ghi_w_m2', 'poa_w_m2', 'dni_w_m2', 'dhi_w_m2', 'ambient_c', 'module_c', 'humidity_pct', 'rain_mm', 'wind_m_s', 'cloud_pct')},
        'pyranometers': {k: r(ir[k], 1) for k in ir.columns},
        'inverters': devices,
    }

wd = wea.groupby('date').agg(ambient=('ambient_c', 'mean'), tmax=('ambient_c', 'max'), rain=('rain_mm', 'sum'), cloud=('cloud_pct', 'mean'), humidity=('humidity_pct', 'mean'))
money = pd.DataFrame({'date': grid.date, 'import_cost': grid.import_kwh * tar.import_rate, 'export_credit': grid.export_kwh * tar.export_rate,
                      'self_value': grid.self_consumed_kwh * tar.import_rate, 'demand_cost': dem.demand_kwh * tar.import_rate}).groupby('date').sum()
bd = bat.groupby('date').agg(charge=('charge_kwh', 'sum'), discharge=('discharge_kwh', 'sum'))
idd = inv[inv.ac_kw > 0].groupby(['date', 'device']).temperature_c.max().unstack()
history = {'date': list(wd.index), **{k: r(wd[k], 1) for k in wd.columns},
           'battery_charge': r(bd.charge, 1), 'battery_discharge': r(bd.discharge, 1),
           **{k: r(money[k], 0) for k in money.columns},
           'inverter_tmax': {k: r(idd[k], 1) for k in idd.columns}}
(root / 'data/studio-data.json').write_text(json.dumps({'replay': replay, 'history': history}, allow_nan=False))
print('days', days, 'history', len(history['date']))
