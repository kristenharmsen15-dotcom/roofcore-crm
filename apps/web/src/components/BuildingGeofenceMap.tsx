
"use client";

import { useEffect } from "react";
import {
  Circle,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L, { type LeafletEvent } from "leaflet";

type BuildingGeofenceMapProps = {
  latitude: number | null;
  longitude: number | null;
  radius: number;
  onPositionChange: (latitude: number, longitude: number) => void;
};

const defaultCenter: [number, number] = [52.1326, 5.2913];

const markerIcon = L.divIcon({
  className: "roofcore-map-marker",
  html: '<div style="width:22px;height:22px;background:#176b4d;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px #0006;"></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

function MapUpdater({
  position,
}: {
  position: [number, number];
}) {
  const map = useMap();

  useEffect(() => {
    map.setView(position, 17);
  }, [map, position]);

  return null;
}

function MapClickHandler({
  onPositionChange,
}: {
  onPositionChange: (latitude: number, longitude: number) => void;
}) {
  useMapEvents({
    click(event) {
      onPositionChange(event.latlng.lat, event.latlng.lng);
    },
  });

  return null;
}

export default function BuildingGeofenceMap({
  latitude,
  longitude,
  radius,
  onPositionChange,
}: BuildingGeofenceMapProps) {
  const hasPosition = latitude !== null && longitude !== null;

  const position: [number, number] = hasPosition
    ? [latitude, longitude]
    : defaultCenter;

  return (
    <div style={{ width: "100%", height: 380, borderRadius: 10, overflow: "hidden" }}>
      <MapContainer
        center={position}
        zoom={hasPosition ? 17 : 7}
        scrollWheelZoom
        style={{ width: "100%", height: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapUpdater position={position} />

        <MapClickHandler onPositionChange={onPositionChange} />

        {hasPosition && (
          <>
            <Circle
              center={position}
              radius={radius}
              pathOptions={{
                color: "#176b4d",
                fillColor: "#2ca875",
                fillOpacity: 0.18,
                weight: 2,
              }}
            />

            <Marker
              position={position}
              icon={markerIcon}
              draggable
              eventHandlers={{
                dragend(event: LeafletEvent) {
                  const marker = event.target;
                  const location = marker.getLatLng();

                  onPositionChange(location.lat, location.lng);
                },
              }}
            />
          </>
        )}
      </MapContainer>
    </div>
  );
}
