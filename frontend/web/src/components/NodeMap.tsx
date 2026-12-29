import { useMemo } from 'react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer } from 'react-leaflet'
import type { Graph, GraphNode } from '../api'
import { C } from '../theme'

const SJCET: [number, number] = [9.727, 76.727]

const KIND_LABEL: Record<string, string> = {
  sjcet: 'SJCET register (target)',
  gsod: 'NOAA GSOD station',
  power: 'Reanalysis grid node (NASA POWER)',
  era5: 'Reanalysis grid node (ERA5)',
}

function style(n: GraphNode) {
  if (n.kind === 'sjcet') return { radius: 11, color: C.board, weight: 3, fillColor: C.yellow, fillOpacity: 1 }
  if (n.kind === 'gsod') return { radius: 8, color: C.board, weight: 2, fillColor: C.blue, fillOpacity: 1 }
  return { radius: n.region === 'fine' ? 4 : 3, color: C.chalk3, weight: 1, fillColor: C.chalk, fillOpacity: 0.5 }
}

/** Leaflet's own markup themed with Tailwind arbitrary variants (no stylesheet of ours). */
const leafletDark = [
  'h-full w-full bg-board-2 font-sans',
  '[&_.leaflet-bar]:border-chalk/20 [&_.leaflet-bar]:shadow-none',
  '[&_.leaflet-bar_a]:border-chalk/20 [&_.leaflet-bar_a]:bg-board-2 [&_.leaflet-bar_a]:text-chalk [&_.leaflet-bar_a:hover]:bg-board-3',
  '[&_.leaflet-control-attribution]:bg-board/85 [&_.leaflet-control-attribution]:text-chalk-3 [&_.leaflet-control-attribution_a]:text-chalk-2',
  '[&_.leaflet-popup-content-wrapper]:bg-board-2 [&_.leaflet-popup-content-wrapper]:text-chalk [&_.leaflet-popup-tip]:bg-board-2',
  '[&_.leaflet-popup-content]:text-sm [&_a.leaflet-popup-close-button]:text-chalk-2',
].join(' ')

/** Graph nodes around SJCET, coloured by kind; optional edges; click a node for details. */
export default function NodeMap({ graph, showEdges }: { graph: Graph; showEdges: boolean }) {
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph])
  // stations last so they draw on top of the grid
  const nodes = useMemo(() => [...graph.nodes].sort((a, b) => Number(a.kind !== 'power') - Number(b.kind !== 'power')), [graph])
  const edges = useMemo(
    () =>
      showEdges
        ? graph.edges
            .filter(([s, t]) => s < t) // each undirected edge once
            .map(([s, t]) => [byId.get(s)!, byId.get(t)!])
            .filter(([a, b]) => b && Math.abs(a.lat - SJCET[0]) < 6 && Math.abs(a.lon - SJCET[1]) < 6)
        : [],
    [graph, byId, showEdges],
  )
  return (
    <MapContainer center={SJCET} zoom={8} preferCanvas scrollWheelZoom={false} className={leafletDark} aria-label="Map of graph nodes around SJCET">
      <TileLayer
        className="brightness-75 contrast-95 grayscale invert hue-rotate-60 saturate-50 sepia-40"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {edges.map(([a, b], i) => {
        const hot = a.kind === 'sjcet' || b.kind === 'sjcet'
        return <Polyline key={i} positions={[[a.lat, a.lon], [b.lat, b.lon]]} pathOptions={{ color: hot ? C.yellow : C.chalk3, weight: hot ? 2 : 1, opacity: 0.6, dashArray: '3 4' }} />
      })}
      {nodes.map((n) => (
        <CircleMarker key={n.id} center={[n.lat, n.lon]} pathOptions={style(n)} radius={style(n).radius}>
          <Popup>
            <strong>{n.name ?? `Node ${n.id}`}</strong>
            <br />
            {KIND_LABEL[n.kind] ?? n.kind}
            {n.kind === 'power' && ` · ${n.region === 'fine' ? '0.5°' : n.region === 'sjcet' ? 'at SJCET' : '1°'} grid`}
            <br />
            Lat {n.lat.toFixed(3)}, Lon {n.lon.toFixed(3)}
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
