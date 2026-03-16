// src/App.jsx
import { useState } from 'react';
import pipelineData from './pipeline_data.json';
import TopBar              from './components/TopBar';
import PipelineSchematic   from './components/PipelineSchematic';
import WallThicknessChart  from './components/WallThicknessChart';
import ProcessConditions   from './components/ProcessConditions';
import ExplainabilityChart from './components/ExplainabilityChart';
import PrescriptionCard    from './components/PrescriptionCard';

const gridStyle = {
  display: 'grid',
  gridTemplateRows: 'auto 210px 1fr 1fr',
  gridTemplateColumns: '1fr 1fr',
  height: '100vh',
  gap: '1px',
  background: 'var(--border)',
};
const fullRow = { gridColumn: '1 / -1' };
const panel = {
  background: 'var(--surface)',
  padding: '12px 16px',
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
};

export default function App() {
  const [selectedId, setSelectedId] = useState('IP-001');
  const point = pipelineData.inspection_points.find(p => p.id === selectedId);

  return (
    <div style={gridStyle}>
      <div style={{...fullRow, ...panel, padding: '0 16px'}}>
        <TopBar data={pipelineData} />
      </div>
      <div style={{...fullRow, ...panel, padding: '8px 16px'}}>
        <PipelineSchematic
          data={pipelineData}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </div>
      <div style={panel}>
        <WallThicknessChart point={point} />
      </div>
      <div style={panel}>
        <ProcessConditions data={pipelineData} />
      </div>
      <div style={panel}>
        <ExplainabilityChart point={point} />
      </div>
      <div style={panel}>
        <PrescriptionCard point={point} />
      </div>
    </div>
  );
}
