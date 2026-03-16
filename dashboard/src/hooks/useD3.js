// src/hooks/useD3.js
import { useRef, useEffect } from 'react';
import * as d3 from 'd3';

export function useD3(renderFn, deps) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return;
    const sel = d3.select(ref.current);
    sel.selectAll('*').remove();
    renderFn(sel);
    // no return cleanup — removal happens at start of next render
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}
