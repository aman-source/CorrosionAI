// src/components/ExplainabilityChart.jsx
import * as d3 from 'd3';
import { useD3 } from '../hooks/useD3';

const FACTOR_COLORS = {
  'Geometry Effect':        '#f97316',
  'Inhibitor Deficit':      '#ef4444',
  'Water Cut Exposure':     '#3b82f6',
  'Temperature Impact':     '#f59e0b',
  'CO₂ Exposure':           '#fb923c',
  'pH Effect':              '#a78bfa',
  'Elevation/Water Accum.': '#34d399',
};

export default function ExplainabilityChart({ point }) {
  const factors = [...point.feature_importances].sort((a,b) => b.value - a.value);

  const ref = useD3((svg) => {
    const W  = ref.current.clientWidth  || 600;
    const H  = ref.current.clientHeight || 240;
    const LEFT = 148, RIGHT = 40, TOP = 8;
    const barW = W - LEFT - RIGHT;
    const barH = Math.floor((H - TOP) / factors.length) - 3;

    svg.attr('width', W).attr('height', H);
    const xS = d3.scaleLinear().domain([0, d3.max(factors, d=>d.value)]).range([0, barW]);

    factors.forEach((d, i) => {
      const y = TOP + i * (barH + 3);
      const g = svg.append('g').attr('transform', `translate(0,${y})`);
      const color = FACTOR_COLORS[d.factor] || '#64748b';

      // Factor label
      g.append('text').attr('x', LEFT - 6).attr('y', barH/2).attr('dy','0.35em')
        .attr('text-anchor','end').attr('fill','#94a3b8').attr('font-size','10px').text(d.factor);

      // Bar background
      g.append('rect').attr('x', LEFT).attr('y', 0)
        .attr('width', barW).attr('height', barH)
        .attr('fill','#1f2937').attr('rx', 2);

      // Bar fill (animated width)
      g.append('rect').attr('x', LEFT).attr('y', 0)
        .attr('height', barH).attr('fill', color).attr('rx', 2).attr('opacity', 0.85)
        .attr('width', 0)
        .transition().duration(600).ease(d3.easeCubicOut)
        .attr('width', xS(d.value));

      // Value label — appears after bar animation completes
      g.append('text')
        .text(`${(d.value * 100).toFixed(0)}%`)
        .attr('x', LEFT + xS(d.value) + 5).attr('y', barH/2).attr('dy','0.35em')
        .attr('fill', color).attr('font-size','10px').attr('font-weight', 600)
        .attr('opacity', 0)
        .transition().delay(580).duration(160)
        .attr('opacity', 1);
    });
  }, [point]);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div style={{ color: 'var(--muted)', fontSize: '11px', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
        Why This Prediction — {point.name}
      </div>
      <svg ref={ref} style={{ flex: 1, width: '100%', display: 'block', minHeight: 0 }} />
    </div>
  );
}
