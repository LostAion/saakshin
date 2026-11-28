import { useEffect, useRef } from 'react';
import L from 'leaflet';

function riskColor(risk) {
  const r = (risk || 'Low').toLowerCase();
  if (r === 'high') return '#DC2626';
  if (r === 'medium') return '#D97706';
  return '#16A34A';
}

export function PlotGeoMap({
  mode = 'regional',
  plots = [],
  plot = null,
  userLat = null,
  userLng = null,
  simulatedOnSite = false,
  onSelectPlot = null,
  heightClass = 'h-48',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const onSelectPlotRef = useRef(onSelectPlot);
  onSelectPlotRef.current = onSelectPlot;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter =
      mode === 'single' && plot ? [plot.lat, plot.lng] : [17.8, 76.8];
    const initialZoom = mode === 'single' ? 13 : 5;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [mode, plot?.id]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (mode === 'single' && plot) {
      L.circle([plot.lat, plot.lng], {
        radius: 2000,
        color: '#14532D',
        weight: 2,
        fillColor: '#16A34A',
        fillOpacity: 0.12,
      }).addTo(group);

      L.circleMarker([plot.lat, plot.lng], {
        radius: 7,
        color: '#14532D',
        fillColor: '#14532D',
        fillOpacity: 1,
      })
        .bindTooltip(plot.name, { direction: 'top' })
        .addTo(group);

      const dotLat = simulatedOnSite ? plot.lat + 0.0003 : userLat;
      const dotLng = simulatedOnSite ? plot.lng + 0.0003 : userLng;

      if (dotLat != null && dotLng != null) {
        L.circleMarker([dotLat, dotLng], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2,
          fillColor: simulatedOnSite ? '#16A34A' : '#2563EB',
          fillOpacity: 1,
        })
          .bindTooltip(simulatedOnSite ? 'Simulated On-Site GPS' : 'Your GPS', {
            direction: 'bottom',
          })
          .addTo(group);
        map.fitBounds(
          L.latLngBounds([
            [plot.lat, plot.lng],
            [dotLat, dotLng],
          ]).pad(0.45),
          { maxZoom: 13 }
        );
      } else {
        map.setView([plot.lat, plot.lng], 13);
      }
      return;
    }

    if (mode === 'regional' && plots.length > 0) {
      const bounds = [];
      plots.forEach((p) => {
        const color = riskColor(p.latest_mrl_risk);
        L.circle([p.lat, p.lng], {
          radius: 2000,
          color,
          weight: 1,
          fillColor: color,
          fillOpacity: 0.12,
        }).addTo(group);

        const marker = L.circleMarker([p.lat, p.lng], {
          radius: 8,
          color: '#FFFFFF',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.95,
        }).addTo(group);

        marker.bindTooltip(`${p.id} • ${p.latest_mrl_risk} Risk`, { direction: 'top' });
        marker.on('click', () => {
          if (onSelectPlotRef.current) onSelectPlotRef.current(p);
        });
        bounds.push([p.lat, p.lng]);
      });

      if (bounds.length > 0) {
        map.fitBounds(L.latLngBounds(bounds).pad(0.2));
      }
    }
  }, [mode, plots, plot, userLat, userLng, simulatedOnSite]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-xl overflow-hidden border-2 border-[#2E4735] z-0`}
    />
  );
}
