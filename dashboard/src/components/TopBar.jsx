// src/components/TopBar.jsx
export default function TopBar({ data }) {
  const h = data.health_score;
  const color = h >= 80 ? 'var(--safe)' : h >= 60 ? 'var(--watch)' : h >= 40 ? 'var(--warning)' : 'var(--critical)';
  const date = new Date().toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });

  return (
    <div style={{display:'flex', alignItems:'center', gap:'24px', height:'48px'}}>
      <span style={{fontWeight:700, fontSize:'15px', letterSpacing:'0.5px'}}>
        Pipeline PL-1001
      </span>
      <span style={{color:'var(--muted)', fontSize:'12px'}}>
        {data.pipeline.service}
      </span>
      <span style={{color:'var(--muted)', fontSize:'12px'}}>
        {data.pipeline.material}
      </span>
      <div style={{marginLeft:'auto', display:'flex', alignItems:'center', gap:'8px'}}>
        <span style={{color:'var(--muted)', fontSize:'12px'}}>Plant Health</span>
        <span style={{color, fontWeight:700, fontSize:'20px'}}>{h}%</span>
        <span style={{color:'var(--muted)', fontSize:'12px', marginLeft:'16px'}}>{date}</span>
      </div>
    </div>
  );
}
