// dashboard/scripts/generate-seed.mjs
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));
const OUT   = join(__dir, '..', 'src', 'pipeline_data.json');

const N = 104, PS = 39, PE = 55;
const NWT = 12.7, MINWT = 5.0;

// Seeded pseudo-random (mulberry32)
let _s = 42;
const rand = () => { _s = (_s + 0x6D2B79F5)|0; let t = Math.imul(_s^_s>>>15,1|_s); t=(t+Math.imul(t^t>>>7,61|t))^t; return ((t^t>>>14)>>>0)/4294967296; };
const randn = (m,s) => { const u=rand()+1e-9, v=rand(); return m+s*Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); };
const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
const r1 = v => Math.round(v*10)/10;
const r2 = v => Math.round(v*100)/100;
const r3 = v => Math.round(v*1000)/1000;

const weeks = Array.from({length:N},(_,i)=>i+1);
const t = weeks.map(w=>(w/52)*2*Math.PI);
const temperature_c   = t.map(ti=>clamp(65+10*Math.sin(ti-Math.PI/2)+randn(0,3),40,95));
const pressure_bar    = t.map(ti=>clamp(55+3*Math.sin(ti)+randn(0,2),35,75));
const flow_velocity_ms= weeks.map(()=>clamp(3.5+randn(0,0.5),1.5,6.0));
const water_cut_pct   = t.map(ti=>clamp(15+8*Math.sin(ti+Math.PI)+randn(0,3),5,40));
const co2_bar         = temperature_c.map(tc=>clamp(2.5+0.3*(tc-65)/10+randn(0,0.2),1.5,4.0));
const ph              = co2_bar.map(c=>clamp(5.2-0.3*(c-2.5)+randn(0,0.05),4.5,6.0));
const inhibitor_ppm   = weeks.map((_,i)=>clamp((i>=PS&&i<PE?8:18)+randn(0,0.5),0,30));

const GF = {straight:1.0,elbow:2.2,tee:1.8,reducer:1.6,dead_leg:2.5,weld:1.4};
const CF = {'6_oclock':1.5,'3_oclock':1.1,'12_oclock':0.6};

const IPS = [
  {id:'IP-001',name:'Inlet Straight',   pos:15,   geom:'straight', clock:'6_oclock',  elev:0.0},
  {id:'IP-002',name:'First Elbow',       pos:120,  geom:'elbow',    clock:'6_oclock',  elev:-1.2},
  {id:'IP-003',name:'Low Point Section', pos:250,  geom:'straight', clock:'6_oclock',  elev:-3.5},
  {id:'IP-004',name:'Reducer 12-to-10',  pos:350,  geom:'reducer',  clock:'6_oclock',  elev:-2.0},
  {id:'IP-005',name:'Post-Reducer',      pos:400,  geom:'straight', clock:'6_oclock',  elev:-1.5},
  {id:'IP-006',name:'Second Elbow',      pos:500,  geom:'elbow',    clock:'3_oclock',  elev:0.0},
  {id:'IP-007',name:'Tee Junction',      pos:600,  geom:'tee',      clock:'6_oclock',  elev:0.5},
  {id:'IP-008',name:'Dead Leg Entry',    pos:620,  geom:'dead_leg', clock:'6_oclock',  elev:0.5},
  {id:'IP-009',name:'Mid Straight',      pos:750,  geom:'straight', clock:'12_oclock', elev:1.0},
  {id:'IP-010',name:'Third Elbow',       pos:900,  geom:'elbow',    clock:'6_oclock',  elev:-0.5},
  {id:'IP-011',name:'Weld Joint',        pos:1000, geom:'weld',     clock:'6_oclock',  elev:0.0},
  {id:'IP-012',name:'Outlet Straight',   pos:1150, geom:'straight', clock:'6_oclock',  elev:0.5},
];

function inh_eff(p){return p>=18?0.25:p<=8?0.70:0.70-(p-8)/10*0.45;}
function elev_f(e){return 1+0.1*Math.max(0,-e);}

function wallLoss(ip, ovInh=null){
  const g=GF[ip.geom], c=CF[ip.clock], e=elev_f(ip.elev);
  let tot=0, res=[];
  for(let i=0;i<N;i++){
    const inh=ovInh!==null?ovInh:inhibitor_ppm[i];
    const tf=0.05*(temperature_c[i]-40)/55;
    const cf=co2_bar[i]/4;
    const pf=(6-ph[i])/1.5;
    const ff=Math.max(0.3,1-0.5*((flow_velocity_ms[i]-3)/3)**2);
    const rate=0.15*(1+tf)*(1+cf)*(1+pf)*ff;
    tot+=rate*g*c*e*inh_eff(inh)/52;
    res.push(tot);
  }
  return res;
}

const FACTORS = ['Geometry Effect','Inhibitor Deficit','Water Cut Exposure',
  'Temperature Impact','CO₂ Exposure','pH Effect','Elevation/Water Accum.'];
const GEOM_BASE = {straight:[0.2,0.1,0.1,0.15,0.15,0.15,0.15],
  elbow:[0.35,0.15,0.1,0.12,0.12,0.08,0.08],
  dead_leg:[0.4,0.2,0.1,0.1,0.1,0.05,0.05],
  tee:[0.3,0.12,0.12,0.12,0.12,0.12,0.1],
  reducer:[0.25,0.15,0.1,0.15,0.15,0.1,0.1],
  weld:[0.22,0.12,0.12,0.14,0.14,0.14,0.12]};

const PRESC = {
  dead_leg:['Install secondary inhibitor injection at dead leg entry. Increase pigging to quarterly intervals.',4500],
  elbow:   ['Maintain inhibitor above 15 ppm continuously. Schedule UT inspection within 3 months.',1200],
  tee:     ['Install flow turbulator upstream to improve inhibitor distribution at tee junction.',2800],
  reducer: ['Increase inhibitor to 22 ppm to compensate for velocity increase at reducer.',1500],
  weld:    ['Apply weld seam inspection. Maintain inhibitor at 20+ ppm. Verify integrity at next ILI.',3200],
  straight:['Continue monitoring. Maintain inhibitor above 16 ppm.',800],
};

const ip_data = IPS.map(ip=>{
  const loss_arr = wallLoss(ip);
  const cf_arr   = wallLoss(ip, 20.0);
  const loss = loss_arr[103], cf = cf_arr[103];
  const cur  = NWT - loss;
  const ar   = loss/2, rr = cf/2;
  const rem  = cur - MINWT;
  const t0   = ar>0?Math.round(rem/ar*12):999;
  const tcf  = rr>0?Math.round(rem/rr*12):999;
  const risk = ar<0.30?'safe':ar<0.50?'watch':ar<0.80?'warning':'critical';
  const base = GEOM_BASE[ip.geom]||GEOM_BASE.straight;
  const fi   = FACTORS.map((f,i)=>({factor:f,value:r3(base[i]),direction:'risk'}));
  const [action,cost] = PRESC[ip.geom]||PRESC.straight;
  return {
    id:ip.id, name:ip.name, position_m:ip.pos,
    geometry:ip.geom, clock_position:ip.clock, elevation_m:ip.elev,
    risk_level:risk,
    wall_thickness:{
      nominal_mm:NWT,
      measured_month12_mm: r2(NWT-loss_arr[51]+randn(0,0.08)),
      measured_month24_mm: r2(NWT-loss_arr[103]+randn(0,0.08)),
      predicted_current_mm:r2(cur),
      ci_lower_mm:r2(cur-0.15), ci_upper_mm:r2(cur+0.15),
    },
    corrosion_rate_mm_per_year:r3(ar),
    recommended_rate_mm_per_year:r3(rr),
    time_to_threshold_months:t0,
    time_to_threshold_after_months:tcf,
    feature_importances:fi,
    prescription:{
      action, monthly_cost_usd:cost,
      expected_outcome:`Corrosion rate reduced from ${ar.toFixed(2)} to ${rr.toFixed(2)} mm/year.`,
      months_gained:Math.max(0,tcf-t0),
    },
  };
});

const health = Math.round(ip_data.reduce((s,d)=>s+({safe:100,watch:75,warning:40,critical:10}[d.risk_level]||50),0)/ip_data.length);

const out = {
  pipeline:{id:'PL-1001',name:'Pipeline PL-1001',service:'Sweet Service — CO₂',
    material:'API 5L X65 Carbon Steel',diameter_in:12,install_year:2015,
    nominal_wt_mm:NWT,min_allowable_wt_mm:MINWT,length_m:1200},
  health_score:health,
  problem_period:{start_week:PS+1,end_week:PE},
  inspection_points:ip_data,
  dcs_timeseries:{
    weeks,
    temperature_c:temperature_c.map(r1),
    pressure_bar:pressure_bar.map(r1),
    flow_velocity_ms:flow_velocity_ms.map(r2),
    water_cut_pct:water_cut_pct.map(r1),
    co2_bar:co2_bar.map(r2),
    ph:ph.map(r2),
    inhibitor_ppm:inhibitor_ppm.map(r1),
  },
};

mkdirSync(dirname(OUT), {recursive:true});
writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log('Seed data written →', OUT);
console.log('Health score:', health, '%');
ip_data.forEach(d=>console.log(' ',d.id, d.name.padEnd(22), d.risk_level));
