
"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { createClient } from "../lib/supabase";
import "leaflet/dist/leaflet.css";

const BuildingGeofenceMap = dynamic(
  () => import("./BuildingGeofenceMap"),
  {
    ssr: false,
    loading: () => (
      <div style={{ padding: 30, textAlign: "center" }}>
        Loading map...
      </div>
    ),
  }
);

type BuildingGeofenceEditorProps = {
  companyId: string;
  buildingId: string;
  role: string;
};

type Geofence = {
  center_latitude: number;
  center_longitude: number;
  radius_meters: number;
  enabled: boolean;
};

const editableRoles = ["owner", "admin", "manager", "supervisor"];

export default function BuildingGeofenceEditor({
  companyId,
  buildingId,
  role,
}: BuildingGeofenceEditorProps) {
  const supabase = createClient();

  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [radius, setRadius] = useState(100);
  const [enabled, setEnabled] = useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [hasSavedGeofence, setHasSavedGeofence] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const canEdit = editableRoles.includes(role?.toLowerCase());

  useEffect(() => {
    let cancelled = false;

    async function loadGeofence() {
      setLoading(true);
      setError("");

      const { data, error: loadError } = await supabase
        .from("building_geofences")
        .select(
          "center_latitude, center_longitude, radius_meters, enabled"
        )
        .eq("company_id", companyId)
        .eq("building_id", buildingId)
        .maybeSingle();

      if (cancelled) return;

      if (loadError) {
        setError(`Could not load geofence: ${loadError.message}`);
        setLoading(false);
        return;
      }

      if (data) {
        const geofence = data as Geofence;

        setLatitude(Number(geofence.center_latitude));
        setLongitude(Number(geofence.center_longitude));
        setRadius(Number(geofence.radius_meters));
        setEnabled(geofence.enabled);
        setHasSavedGeofence(true);
      }

      setLoading(false);
    }

    loadGeofence();

    return () => {
      cancelled = true;
    };
  }, [companyId, buildingId]);

  function useCurrentLocation() {
    setMessage("");
    setError("");

    if (!navigator.geolocation) {
      setError("GPS location is not supported by this browser.");
      return;
    }

    setGettingLocation(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude);
        setLongitude(position.coords.longitude);

        const accuracy = Math.round(position.coords.accuracy);

        if (accuracy > 100) {
          setMessage(
            `GPS location received, but accuracy is approximately ${accuracy} metres. Move to a location with a clearer GPS signal before saving.`
          );
        } else {
          setMessage(
            `GPS location received. Estimated accuracy: ${accuracy} metres.`
          );
        }

        setGettingLocation(false);
      },
      (gpsError) => {
        let description = "Unable to retrieve your GPS location.";

        if (gpsError.code === gpsError.PERMISSION_DENIED) {
          description =
            "Location permission was denied. Allow location access in your browser and try again.";
        } else if (gpsError.code === gpsError.TIMEOUT) {
          description =
            "GPS request timed out. Try again somewhere with a clearer GPS signal.";
        }

        setError(description);
        setGettingLocation(false);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20000,
      }
    );
  }

  function changePosition(newLatitude: number, newLongitude: number) {
    setLatitude(newLatitude);
    setLongitude(newLongitude);
    setMessage("Map pin moved. Save the changes when you are ready.");
    setError("");
  }

  async function saveGeofence() {
    setMessage("");
    setError("");

    if (latitude === null || longitude === null) {
      setError(
        "Set the building location using GPS or by clicking on the map before saving."
      );
      return;
    }

    if (!Number.isFinite(radius) || radius < 20 || radius > 2000) {
      setError("The radius must be between 20 and 2,000 metres.");
      return;
    }

    setSaving(true);

    const values = {
      center_latitude: latitude,
      center_longitude: longitude,
      radius_meters: radius,
      enabled,
      updated_at: new Date().toISOString(),
    };

    let saveError: { message: string } | null = null;

    if (hasSavedGeofence) {
      const result = await supabase
        .from("building_geofences")
        .update(values)
        .eq("company_id", companyId)
        .eq("building_id", buildingId);

      saveError = result.error;
    } else {
      const result = await supabase
        .from("building_geofences")
        .insert({
          company_id: companyId,
          building_id: buildingId,
          ...values,
        });

      saveError = result.error;
    }

    if (saveError) {
      setError(`Could not save geofence: ${saveError.message}`);
      setSaving(false);
      return;
    }

    setHasSavedGeofence(true);
    setMessage("Building geofence saved successfully.");
    setSaving(false);
  }

  const sectionStyle: React.CSSProperties = {
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 22,
    marginTop: 24,
  };

  const buttonStyle: React.CSSProperties = {
    border: "none",
    borderRadius: 8,
    padding: "10px 16px",
    fontWeight: 600,
    cursor: "pointer",
  };

  if (loading) {
    return (
      <section style={sectionStyle}>
        <p>Loading building geofence...</p>
      </section>
    );
  }

  return (
    <section style={sectionStyle}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>
            Job Site Geofence
          </h2>
          <p style={{ color: "#6b7280", marginTop: 6 }}>
            Set the permitted GPS area for employee time tracking.
          </p>
        </div>

        <span
          style={{
            background: enabled ? "#dcfce7" : "#f3f4f6",
            color: enabled ? "#166534" : "#4b5563",
            padding: "6px 10px",
            borderRadius: 20,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {enabled ? "Geofence enabled" : "Geofence disabled"}
        </span>
      </div>

      {!hasSavedGeofence && (
        <div
          style={{
            background: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: 8,
            padding: 12,
            marginTop: 16,
            color: "#92400e",
          }}
        >
          No geofence has been configured for this building yet.
        </div>
      )}

      <div style={{ marginTop: 18 }}>
        <BuildingGeofenceMap
          latitude={latitude}
          longitude={longitude}
          radius={radius}
          onPositionChange={changePosition}
        />
      </div>

      {latitude !== null && longitude !== null && (
        <div
          style={{
            marginTop: 10,
            fontSize: 13,
            color: "#6b7280",
          }}
        >
          Latitude: {latitude.toFixed(7)}
          {" · "}
          Longitude: {longitude.toFixed(7)}
        </div>
      )}

      {canEdit ? (
        <>
          <div
            style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
              marginTop: 18,
            }}
          >
            <button
              type="button"
              onClick={useCurrentLocation}
              disabled={gettingLocation}
              style={{
                ...buttonStyle,
                background: "#176b4d",
                color: "#ffffff",
                opacity: gettingLocation ? 0.6 : 1,
              }}
            >
              {gettingLocation
                ? "Getting GPS location..."
                : "Use my current GPS location"}
            </button>
          </div>

          <p style={{ fontSize: 13, color: "#6b7280" }}>
            You can also click anywhere on the map or drag the pin to
            adjust the building location.
          </p>

          <div style={{ marginTop: 20 }}>
            <label
              htmlFor="geofence-radius"
              style={{
                display: "block",
                fontWeight: 600,
                marginBottom: 8,
              }}
            >
              Permitted radius (metres)
            </label>

            <input
              id="geofence-radius"
              type="number"
              min={20}
              max={2000}
              step={10}
              value={radius}
              onChange={(event) =>
                setRadius(Number(event.target.value))
              }
              style={{
                width: "100%",
                maxWidth: 220,
                padding: 10,
                border: "1px solid #d1d5db",
                borderRadius: 8,
                fontSize: 15,
              }}
            />

            <p style={{ fontSize: 13, color: "#6b7280" }}>
              Default: 100 metres. Allowed range: 20–2,000 metres.
            </p>
          </div>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 18,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            Enable this building's geofence
          </label>

          <div style={{ marginTop: 20 }}>
            <button
              type="button"
              onClick={saveGeofence}
              disabled={saving || latitude === null || longitude === null}
              style={{
                ...buttonStyle,
                background: "#176b4d",
                color: "#ffffff",
                opacity: saving ? 0.6 : 1,
              }}
            >
              {saving ? "Saving..." : "Save geofence"}
            </button>
          </div>
        </>
      ) : (
        <p style={{ color: "#6b7280", marginTop: 16 }}>
          You can view this geofence, but only a supervisor or
          authorized manager can change its settings.
        </p>
      )}

      {message && (
        <p
          role="status"
          style={{ color: "#166534", marginTop: 16 }}
        >
          {message}
        </p>
      )}

      {error && (
        <p
          role="alert"
          style={{ color: "#b91c1c", marginTop: 16 }}
        >
          {error}
        </p>
      )}
    </section>
  );
}
