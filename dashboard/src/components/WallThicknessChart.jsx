// src/components/WallThicknessChart.jsx
import * as d3 from 'd3';
import { useD3 } from '../hooks/useD3';

export default function WallThicknessChart({ point }) {
  const ref = useD3((svg) => {
    const W = ref.current.clientWidth  || 600;
    const H = ref.current.clientHeight || 280;
    const m = { top: 28, right: 24, bottom: 36, left: 52 };
    const iW = W - m.left - m.right;
    const iH = H - m.top - m.bottom;
    svg.attr('width', W).attr('height', H);
    const g = svg.append('g').attr('transform', `translate(${m.left},${m.top})`);

    const wt = point.wall_thickness;
    const rate = point.corrosion_rate_mm_per_year;
    const curMonth = 26; // approx "now" = 2 years + 2 months

    // Extend x-axis to show projected life
    const projMonths = Math.min(curMonth + Math.ceil(point.time_to_threshold_months * 0.4), 120);
    const xScale = d3.scaleLinear().domain([0, projMonths]).range([0, iW]);
    const yScale = d3.scaleLinear().domain([4.0, 13.5]).range([iH, 0]);

    // Historical + current data points
    const knownPts = [
      { month: 0,        t: wt.nominal_mm },
      { month: 12,       t: wt.measured_month12_mm },
      { month: 24,       t: wt.measured_month24_mm },
      { month: curMonth, t: wt.predicted_current_mm },
    ];

    // Projected trend
    const projPts = d3.range(curMonth, projMonths + 1, 3).map(m => ({
      month: m,
      t: wt.predicted_current_mm - rate * (m - curMonth) / 12,
    })).filter(p => p.t >= 4.0);

    // CI area for known segment
    const ciPts = knownPts.slice(1).map(p => ({
      month: p.month, lo: p.t - 0.15, hi: p.t + 0.15
    }));

    // CI area
    const area = d3.area().x(d => xScale(d.month)).y0(d => yScale(d.lo)).y1(d => yScale(d.hi)).curve(d3.curveCatmullRom);
    g.append('path').datum(ciPts).attr('fill', 'var(--accent)').attr('opacity', 0.12).attr('d', area);

    // Projected trend line (dashed)
    const lineProj = d3.line().x(d => xScale(d.month)).y(d => yScale(d.t)).curve(d3.curveLinear);
    g.append('path').datum(projPts).attr('fill', 'none')
      .attr('stroke', 'var(--accent)').attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '5,3').attr('opacity', 0.6).attr('d', lineProj);

    // Historical line (solid)
    const lineHist = d3.line().x(d => xScale(d.month)).y(d => yScale(d.t)).curve(d3.curveCatmullRom);
    g.append('path').datum(knownPts).attr('fill', 'none')
      .attr('stroke', 'var(--accent)').attr('stroke-width', 2).attr('d', lineHist);

    // Nominal rule
    g.append('line')
      .attr('x1', 0).attr('x2', iW)
      .attr('y1', yScale(12.7)).attr('y2', yScale(12.7))
      .attr('stroke', '#475569').attr('stroke-dasharray', '4,3').attr('stroke-width', 1);
    g.append('text').attr('x', iW + 3).attr('y', yScale(12.7)).attr('dy', '0.35em')
      .attr('fill', '#475569').attr('font-size', '9px').text('NOM');

    // Min allowable rule (red)
    g.append('line')
      .attr('x1', 0).attr('x2', iW)
      .attr('y1', yScale(5.0)).attr('y2', yScale(5.0))
      .attr('stroke', 'var(--critical)').attr('stroke-dasharray', '4,3').attr('stroke-width', 1);
    g.append('text').attr('x', iW + 3).attr('y', yScale(5.0)).attr('dy', '0.35em')
      .attr('fill', 'var(--critical)').attr('font-size', '9px').text('MIN');

    // "Now" vertical rule + label
    g.append('line')
      .attr('x1', xScale(curMonth)).attr('x2', xScale(curMonth))
      .attr('y1', 0).attr('y2', iH)
      .attr('stroke', '#475569').attr('stroke-dasharray', '3,3').attr('stroke-width', 1);
    g.append('text')
      .attr('x', xScale(curMonth) + 3).attr('y', 4)
      .attr('fill', '#475569').attr('font-size', '9px').text('Now');

    // Measured dots
    const measuredPts = knownPts.slice(1, 3); // month 12 + 24
    g.selectAll('.meas').data(measuredPts).enter()
      .append('circle').attr('class', 'meas')
      .attr('cx', d => xScale(d.month)).attr('cy', d => yScale(d.t))
      .attr('r', 5).attr('fill', 'var(--accent)').attr('stroke', '#0a0f1a').attr('stroke-width', 2);

    // Predicted "now" dot
    g.append('circle')
      .attr('cx', xScale(curMonth)).attr('cy', yScale(wt.predicted_current_mm))
      .attr('r', 5).attr('fill', 'var(--warning)').attr('stroke', '#0a0f1a').attr('stroke-width', 2);

    // Axes
    g.append('g').attr('transform', `translate(0,${iH})`).call(
      d3.axisBottom(xScale).ticks(6).tickFormat(d => `M${d}`)
    ).call(ax => { ax.select('.domain').attr('stroke','#334155'); ax.selectAll('text').attr('fill','#64748b').attr('font-size','10px'); ax.selectAll('.tick line').attr('stroke','#334155'); });

    g.append('g').call(
      d3.axisLeft(yScale).ticks(5).tickFormat(d => `${d}`)
    ).call(ax => { ax.select('.domain').attr('stroke','#334155'); ax.selectAll('text').attr('fill','#64748b').attr('font-size','10px'); ax.selectAll('.tick line').attr('stroke','#334155'); });

    // Y axis label
    g.append('text').attr('transform','rotate(-90)').attr('x',-iH/2).attr('y',-38)
      .attr('text-anchor','middle').attr('fill','#64748b').attr('font-size','10px').text('Wall Thickness (mm)');

    // Time-to-threshold label
    const riskColor = { safe:'var(--safe)', watch:'var(--watch)', warning:'var(--warning)', critical:'var(--critical)' };
    svg.append('text')
      .attr('x', m.left).attr('y', 14).attr('fill', riskColor[point.risk_level]).attr('font-size', '11px').attr('font-weight', 700)
      .text(`Est. time to threshold: ${point.time_to_threshold_months} months`);
  }, [point]);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div style={{ color: 'var(--muted)', fontSize: '11px', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
        Wall Thickness — {point.name}
      </div>
      <svg ref={ref} style={{ flex: 1, width: '100%', display: 'block', minHeight: 0 }} />
    </div>
  );
}
