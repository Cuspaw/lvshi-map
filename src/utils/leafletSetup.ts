import L from 'leaflet';

// leaflet.markercluster expects global `L` at module evaluation time
(globalThis as unknown as { L: typeof L }).L = L;

export default L;
