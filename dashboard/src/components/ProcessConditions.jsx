// src/components/ProcessConditions.jsx
import * as d3 from 'd3';
import { useD3 } from '../hooks/useD3';

const VARS = [
  { key: 'temperature_c',    label: 'Temperature',  unit: '°C',  color: '#f59e0b' },
  { key: 'pressure_bar',     label: 'Pressure',     unit: 'bar', color: '#818cf8' },
  { key: 'flow_velocity_ms', label: 'Flow',         unit: 'm/s', color: '#38bdf8' },
  { key: 'water_cut_pct',    label: 'Water Cut',    unit: '%',   color: '#34d399' },
  { key: 'co2_bar',          label: 'CO₂ pCO₂',    unit: 'bar', color: '#fb923c' },
  { key: 'ph',               label: 'pH',           unit: '',    color: '#a78bfa' },
  { key: 'inhibitor_ppm',    label: 'Inhibitor',    unit: 'ppm', color: '#f472b6' },
];

export default function ProcessConditions({ data }) {
  const dcs = data.dcs_timeseries;
  const ps  = data.problem_period.start_week;
  const pe  = data.problem_period.end_week;

  const ref = useD3((svg) => {
    const W  = ref.current.clientWidth  || 600;
    const H  = ref.current.clientHeight || 260;
    const rowH = H / VARS.length;
    const LEFT = 72, RIGHT = 38;
    const sparkW = W - LEFT - RIGHT;

    svg.attr('width', W).attr('height', H);

    VARS.forEach((v, i) => {
      const vals  = dcs[v.key];
      const weeks = dcs.weeks;
      const last  = vals[vals.length - 1];
      const y0    = i * rowH;
      const g     = svg.append('g').attr('transform', `translate(0,${y0})`);

      const xS = d3.scaleLinear().domain([1, 104]).range([LEFT, LEFT + sparkW]);
      const yS = d3.scaleLinear().domain([d3.min(vals)*0.95, d3.max(vals)*1.05]).range([rowH - 4, 4]);

      // Problem period band
      g.append('rect')
        .attr('x', xS(ps)).attr('y', 2)
        .attr('width', xS(pe) - xS(ps)).attr('height', rowH - 4)
        .attr('fill', '#ef4444').attr('opacity', 0.08);

      // Sparkline
      const line = d3.line().x((_,i)=>xS(weeks[i])).y(d=>yS(d)).curve(d3.curveBasis);
      g.append('path').datum(vals)
        .attr('fill', 'none').attr('stroke', v.color).attr('stroke-width', 1.5).attr('opacity', 0.9)
        .attr('d', line);

      // Label left
      g.append('text').attr('x', 4).attr('y', rowH/2).attr('dy','0.35em')
        .attr('fill','#94a3b8').attr('font-size','10px').text(v.label);

      // Current value right
      g.append('text').attr('x', W - 4).attr('y', rowH/2).attr('dy','0.35em')
        .attr('text-anchor','end').attr('fill', v.color).attr('font-size','10px').attr('font-weight',600)
        .text(`${last.toFixed(1)}${v.unit}`);

      // Separator line
      if (i > 0) g.append('line').attr('x1',0).attr('x2',W).attr('stroke','#1f2937').attr('stroke-width',1);
    });

    // "Problem Period" annotation — scale already includes LEFT in range
    const annScale = d3.scaleLinear().domain([1, 104]).range([LEFT, LEFT + sparkW]);
    const midX = (annScale(ps) + annScale(pe)) / 2;
    svg.append('text').attr('x', midX).attr('y', 10)
      .attr('text-anchor','middle').attr('fill','#ef4444').attr('font-size','8px').attr('opacity',0.7)
      .text('Inhibitor drop');
  }, [data]);  // re-renders if data changes; ensures dims are read after layout

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div style={{ color: 'var(--muted)', fontSize: '11px', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
        Process Conditions — 2yr History
      </div>
      <svg ref={ref} style={{ flex: 1, width: '100%', display: 'block', minHeight: 0 }} />
    </div>
  );
}
