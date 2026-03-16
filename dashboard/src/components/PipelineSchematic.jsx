// src/components/PipelineSchematic.jsx
import * as d3 from 'd3';
import { useD3 } from '../hooks/useD3';

const RISK_COLOR = { safe: '#22c55e', watch: '#eab308', warning: '#f97316', critical: '#ef4444' };

export default function PipelineSchematic({ data, selectedId, onSelect }) {
  const ref = useD3((svg) => {
    const W = ref.current.clientWidth || 900;
    const H = 210;
    svg.attr('width', W).attr('height', H);

    const PAD = { left: 52, right: 52, top: 42, bottom: 28 };
    const iW  = W - PAD.left - PAD.right;
    const iH  = H - PAD.top  - PAD.bottom;

    const xS = d3.scaleLinear().domain([0, 1200]).range([PAD.left, PAD.left + iW]);
    const yS = d3.scaleLinear().domain([-5.0, 2.5]).range([PAD.top + iH, PAD.top]);

    // ── Defs ─────────────────────────────────────────────────────────────────
    const defs = svg.append('defs');

    // Glow filter for selected dot
    const glow = defs.append('filter').attr('id', 'pip-glow')
      .attr('x', '-60%').attr('y', '-60%').attr('width', '220%').attr('height', '220%');
    glow.append('feGaussianBlur').attr('stdDeviation', 5).attr('result', 'blur');
    const fm = glow.append('feMerge');
    fm.append('feMergeNode').attr('in', 'blur');
    fm.append('feMergeNode').attr('in', 'SourceGraphic');

    // ── Reference grid ────────────────────────────────────────────────────────
    // Elevation zero line
    svg.append('line')
      .attr('x1', PAD.left - 8).attr('x2', PAD.left + iW)
      .attr('y1', yS(0)).attr('y2', yS(0))
      .attr('stroke', '#1e293b').attr('stroke-dasharray', '4,4').attr('stroke-width', 1);
    svg.append('text')
      .attr('x', PAD.left - 10).attr('y', yS(0)).attr('dy', '0.35em')
      .attr('text-anchor', 'end').attr('fill', '#334155').attr('font-size', '8px').text('0 m');

    // Low point reference
    svg.append('line')
      .attr('x1', PAD.left - 8).attr('x2', PAD.left + iW)
      .attr('y1', yS(-3.5)).attr('y2', yS(-3.5))
      .attr('stroke', '#1e293b').attr('stroke-dasharray', '2,4').attr('stroke-width', 1).attr('opacity', 0.5);
    svg.append('text')
      .attr('x', PAD.left - 10).attr('y', yS(-3.5)).attr('dy', '0.35em')
      .attr('text-anchor', 'end').attr('fill', '#334155').attr('font-size', '8px').text('−3.5');

    // ── Build point positions ─────────────────────────────────────────────────
    const ips = data.inspection_points.map(ip => ({
      ...ip,
      sx: xS(ip.position_m),
      sy: yS(ip.elevation_m),
    }));

    // ── Pipe path (3 layers = shadow + body + highlight) ─────────────────────
    const pipeLine = d3.line()
      .x(d => d.sx).y(d => d.sy)
      .curve(d3.curveCatmullRom.alpha(0.5));
    const pipeD = pipeLine(ips);

    // Shadow
    svg.append('path').attr('d', pipeD)
      .attr('fill', 'none').attr('stroke', '#0a0f1a')
      .attr('stroke-width', 18).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
    // Body
    svg.append('path').attr('d', pipeD)
      .attr('fill', 'none').attr('stroke', '#1e3a5f')
      .attr('stroke-width', 13).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
    // Mid tone
    svg.append('path').attr('d', pipeD)
      .attr('fill', 'none').attr('stroke', '#2d5a8e')
      .attr('stroke-width', 9).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
    // Highlight (top glint)
    svg.append('path').attr('d', pipeD)
      .attr('fill', 'none').attr('stroke', '#5b9bd5')
      .attr('stroke-width', 2.5).attr('stroke-linecap', 'round').attr('opacity', 0.45);

    // ── Geometry features ─────────────────────────────────────────────────────

    // Helper: draw a pipe stub (shadow + body + highlight) along a sub-path
    function drawPipeStub(pathData) {
      [['#0a0f1a', 18], ['#1e3a5f', 13], ['#2d5a8e', 9]].forEach(([col, sw]) => {
        svg.append('path').attr('d', pathData)
          .attr('fill', 'none').attr('stroke', col)
          .attr('stroke-width', sw).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
      });
      svg.append('path').attr('d', pathData)
        .attr('fill', 'none').attr('stroke', '#5b9bd5').attr('stroke-width', 2.5).attr('opacity', 0.45);
    }

    // TEE branch — IP-007 (vertical branch going UP)
    const tee = ips.find(p => p.id === 'IP-007');
    if (tee) {
      const branchLen = 32;
      drawPipeStub(`M${tee.sx},${tee.sy} L${tee.sx},${tee.sy - branchLen}`);
      // End flange
      svg.append('rect')
        .attr('x', tee.sx - 9).attr('y', tee.sy - branchLen - 5)
        .attr('width', 18).attr('height', 7)
        .attr('fill', '#1e3a5f').attr('stroke', '#5b9bd5').attr('stroke-width', 1).attr('rx', 2);
      svg.append('text')
        .attr('x', tee.sx + 14).attr('y', tee.sy - branchLen)
        .attr('fill', '#64748b').attr('font-size', '8px').attr('dy', '0.35em').text('TEE');
    }

    // DEAD LEG stub — IP-008 (short stub going right then down with blind cap)
    const dl = ips.find(p => p.id === 'IP-008');
    if (dl) {
      const rx = 28, ry = 22;
      drawPipeStub(`M${dl.sx},${dl.sy} l${rx},0 l0,${ry}`);
      // Blind flange (flat cap)
      svg.append('rect')
        .attr('x', dl.sx + rx - 9).attr('y', dl.sy + ry - 1)
        .attr('width', 18).attr('height', 7)
        .attr('fill', '#1e3a5f').attr('stroke', '#ef4444').attr('stroke-width', 1.5).attr('rx', 2);
      svg.append('text')
        .attr('x', dl.sx + rx + 14).attr('y', dl.sy + ry + 3)
        .attr('fill', '#ef4444').attr('font-size', '8px').attr('font-weight', 600).text('DL');
    }

    // REDUCER taper marks — IP-004
    const red = ips.find(p => p.id === 'IP-004');
    if (red) {
      // Two diagonal taper lines above and below
      [[-1, -1], [1, 1]].forEach(([dy1, dy2]) => {
        svg.append('line')
          .attr('x1', red.sx - 10).attr('y1', red.sy + dy1 * 7)
          .attr('x2', red.sx + 10).attr('y2', red.sy + dy2 * 4)
          .attr('stroke', '#5b9bd5').attr('stroke-width', 1.5).attr('opacity', 0.6);
      });
      svg.append('text')
        .attr('x', red.sx).attr('y', red.sy - 18)
        .attr('text-anchor', 'middle').attr('fill', '#64748b').attr('font-size', '8px').text('RED');
    }

    // WELD ring — IP-011
    const weld = ips.find(p => p.id === 'IP-011');
    if (weld) {
      svg.append('ellipse')
        .attr('cx', weld.sx).attr('cy', weld.sy)
        .attr('rx', 4).attr('ry', 9)
        .attr('fill', 'none').attr('stroke', '#94a3b8').attr('stroke-width', 2.5).attr('opacity', 0.7);
      svg.append('ellipse')
        .attr('cx', weld.sx).attr('cy', weld.sy)
        .attr('rx', 2).attr('ry', 9)
        .attr('fill', 'none').attr('stroke', '#5b9bd5').attr('stroke-width', 1).attr('opacity', 0.4);
    }

    // ELBOW arc markers — IP-002, IP-006, IP-010
    ips.filter(p => p.geometry === 'elbow').forEach(elb => {
      svg.append('circle')
        .attr('cx', elb.sx).attr('cy', elb.sy)
        .attr('r', 11)
        .attr('fill', 'none').attr('stroke', '#5b9bd5').attr('stroke-width', 1).attr('stroke-dasharray', '3,3').attr('opacity', 0.5);
    });

    // ── Flanges / couplings at each IP (small perpendicular tick) ─────────────
    ips.forEach(ip => {
      svg.append('line')
        .attr('x1', ip.sx - 1).attr('x2', ip.sx + 1)
        .attr('y1', ip.sy - 8).attr('y2', ip.sy + 8)
        .attr('stroke', '#334155').attr('stroke-width', 3).attr('opacity', 0.6);
    });

    // ── Inspection point dots ─────────────────────────────────────────────────
    const groups = svg.selectAll('.ip-g')
      .data(ips).enter()
      .append('g').attr('class', 'ip-g')
      .attr('transform', d => `translate(${d.sx},${d.sy})`)
      .style('cursor', 'pointer')
      .on('click', (_, d) => onSelect(d.id));

    // Selection halo
    groups.append('circle')
      .attr('r', d => d.id === selectedId ? 18 : 0)
      .attr('fill', 'none').attr('stroke', '#fff').attr('stroke-width', 1.5).attr('opacity', 0.35);

    // Main dot
    groups.append('circle')
      .attr('r', d => d.id === selectedId ? 12 : 8)
      .attr('fill', d => RISK_COLOR[d.risk_level])
      .attr('stroke', '#0a0f1a').attr('stroke-width', 2)
      .attr('filter', d => d.id === selectedId ? 'url(#pip-glow)' : null);

    // Number inside dot
    groups.append('text')
      .attr('text-anchor', 'middle').attr('dy', '0.35em')
      .attr('fill', '#fff').attr('font-size', '7px').attr('font-weight', 700)
      .attr('pointer-events', 'none')
      .text(d => d.id.replace('IP-0', '').replace('IP-', ''));

    // Selected point name + geometry label above
    groups.filter(d => d.id === selectedId).append('text')
      .attr('text-anchor', 'middle').attr('y', -22)
      .attr('fill', '#f1f5f9').attr('font-size', '9px').attr('font-weight', 600)
      .attr('pointer-events', 'none')
      .text(d => `${d.name} · ${d.geometry.replace('_', ' ')}`);

    // Tooltip
    groups.append('title')
      .text(d => `${d.name}\n${d.risk_level.toUpperCase()} · ${d.corrosion_rate_mm_per_year} mm/yr\nElev: ${d.elevation_m}m`);

    // ── Flow direction ────────────────────────────────────────────────────────
    svg.append('text')
      .attr('x', PAD.left).attr('y', PAD.top - 8)
      .attr('fill', '#334155').attr('font-size', '9px').text('Flow ▶');

    // ── Distance labels ───────────────────────────────────────────────────────
    [0, 300, 600, 900, 1200].forEach(m => {
      svg.append('text')
        .attr('x', xS(m)).attr('y', H - 6)
        .attr('text-anchor', 'middle').attr('fill', '#334155').attr('font-size', '8px')
        .text(`${m}m`);
    });

    // ── Legend ────────────────────────────────────────────────────────────────
    const leg = svg.append('g').attr('transform', `translate(${W - 192}, ${PAD.top - 14})`);
    Object.entries(RISK_COLOR).forEach(([level, color], i) => {
      const g = leg.append('g').attr('transform', `translate(${i * 47}, 0)`);
      g.append('circle').attr('r', 4).attr('fill', color);
      g.append('text').attr('x', 7).attr('dy', '0.35em')
        .attr('fill', '#64748b').attr('font-size', '9px')
        .text(level[0].toUpperCase() + level.slice(1));
    });

  }, [data, selectedId]);

  return <svg ref={ref} style={{ width: '100%', display: 'block' }} />;
}
