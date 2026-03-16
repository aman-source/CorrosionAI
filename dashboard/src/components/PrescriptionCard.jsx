// src/components/PrescriptionCard.jsx
const RISK_COLOR = { safe:'#22c55e', watch:'#eab308', warning:'#f97316', critical:'#ef4444' };
const RISK_BG    = { safe:'#052e16', watch:'#422006', warning:'#431407', critical:'#450a0a' };

export default function PrescriptionCard({ point }) {
  const rx   = point.prescription;
  const risk = point.risk_level;
  const rc   = RISK_COLOR[risk];
  const safe = risk === 'safe';

  const metric = (label, value, color='var(--text)') => (
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
      padding:'6px 0', borderBottom:'1px solid var(--border)' }}>
      <span style={{ color:'var(--muted)', fontSize:'11px' }}>{label}</span>
      <span style={{ color, fontWeight:600, fontSize:'13px' }}>{value}</span>
    </div>
  );

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', gap:'10px' }}>
      {/* Header */}
      <div style={{ color:'var(--muted)', fontSize:'11px', textTransform:'uppercase', letterSpacing:'0.08em' }}>
        Recommended Action — {point.name}
      </div>

      {/* Risk badge */}
      <div style={{ background: RISK_BG[risk], border:`1px solid ${rc}`, borderRadius:'6px',
        padding:'8px 12px', display:'flex', alignItems:'center', gap:'10px' }}>
        <div style={{ width:10, height:10, borderRadius:'50%', background:rc, flexShrink:0 }} />
        <span style={{ color:rc, fontWeight:700, fontSize:'13px', textTransform:'uppercase' }}>{risk}</span>
        <span style={{ color:'var(--muted)', fontSize:'11px', marginLeft:'auto' }}>
          {point.corrosion_rate_mm_per_year} mm/yr current
        </span>
      </div>

      {/* Current vs recommended */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'8px' }}>
        {[
          { label:'Current Rate', val:`${point.corrosion_rate_mm_per_year} mm/yr`, color: rc },
          { label:'After Fix',    val:`${point.recommended_rate_mm_per_year} mm/yr`, color:'var(--safe)' },
          { label:'Time to Min WT (now)',  val:`${point.time_to_threshold_months} mo`, color: rc },
          { label:'Time to Min WT (fix)',  val:`${point.time_to_threshold_after_months} mo`, color:'var(--safe)' },
        ].map(({label, val, color}) => (
          <div key={label} style={{ background:'var(--bg)', borderRadius:'4px', padding:'8px 10px' }}>
            <div style={{ color:'var(--muted)', fontSize:'10px', marginBottom:'3px' }}>{label}</div>
            <div style={{ color, fontWeight:700, fontSize:'14px' }}>{val}</div>
          </div>
        ))}
      </div>

      {/* Prescription */}
      {safe ? (
        <div style={{ color:'var(--safe)', fontSize:'12px', fontStyle:'italic', marginTop:'4px' }}>
          No action required — continue monitoring.
        </div>
      ) : (
        <>
          <div style={{ color:'var(--text)', fontSize:'12px', lineHeight:1.6 }}>
            <span style={{ color:'var(--muted)', fontSize:'10px', textTransform:'uppercase', letterSpacing:'0.06em' }}>Action: </span>
            {rx.action}
          </div>
          <div style={{ color:'var(--muted)', fontSize:'11px', lineHeight:1.5 }}>
            {rx.expected_outcome}
          </div>
          {metric('Monthly Cost', rx.monthly_cost_usd > 0 ? `$${rx.monthly_cost_usd.toLocaleString()}/mo` : '—')}
          {metric('Months of Operation Gained', `+${rx.months_gained} months`, 'var(--safe)')}
        </>
      )}
    </div>
  );
}
