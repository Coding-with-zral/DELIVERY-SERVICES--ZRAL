import { GoogleMap, Marker, LoadScript } from "@react-google-maps/api";
import { BARATON_LANDMARKS, coordsToMapPoint } from "../data/catalog";

const mapContainerStyle = {
  width: "100%",
  height: "400px"
};

export default function CampusMap({
  location,
  riderName = "Active rider",
  onSelectLandmark,
  interactiveLandmarks = false
}) {
  const mapsApiKey = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;
  const lat = Number(location?.lat) || 0.2587;
  const lng = Number(location?.lng) || 35.0835;
  const point = coordsToMapPoint(lat, lng);

  if (mapsApiKey) {
    return (
      <div className="map-shell">
        <LoadScript googleMapsApiKey={mapsApiKey}>
          <GoogleMap
            mapContainerStyle={mapContainerStyle}
            center={{ lat, lng }}
            zoom={15}
          >
            <Marker position={{ lat, lng }} title={riderName} />
          </GoogleMap>
        </LoadScript>
        <div className="map-caption">
          <span>{riderName}</span>
          <span className="mono">
            {lat.toFixed(4)}, {lng.toFixed(4)}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="map-shell">
      <svg
        className="map-svg"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label="Baraton campus delivery map showing landmarks and rider position"
      >
        {/* Subtle terrain grid */}
        <defs>
          <pattern id="bx-grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path
              d="M 10 0 L 0 0 0 10"
              fill="none"
              stroke="var(--border)"
              strokeWidth="0.25"
            />
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#bx-grid)" />

        {/* Campus green zone */}
        <ellipse
          cx="42"
          cy="56"
          rx="27"
          ry="24"
          fill="var(--accent-soft)"
          opacity="0.7"
        />

        {/* Road corridors */}
        <path
          d="M 4 8 Q 48 16 96 24"
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M 64 16 L 64 34 Q 60 44 46 52 Q 36 58 26 69"
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M 46 52 L 56 74"
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M 46 52 L 32 46 L 50 21"
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth="1.3"
          strokeDasharray="2 2"
          strokeLinecap="round"
        />

        {/* Landmarks */}
        {BARATON_LANDMARKS.map((lm) => (
          <g
            key={lm.id}
            style={{ cursor: interactiveLandmarks ? "pointer" : "default" }}
            onClick={() => {
              if (interactiveLandmarks && onSelectLandmark) {
                onSelectLandmark(lm);
              }
            }}
          >
            <circle
              cx={lm.x}
              cy={lm.y}
              r={interactiveLandmarks ? 2.4 : 1.8}
              fill="var(--surface)"
              stroke="var(--text-muted)"
              strokeWidth="0.7"
            />
            <text
              x={lm.x + 2.8}
              y={lm.y + 0.9}
              fontSize="2.7"
              fontWeight="500"
              fill="var(--text-muted)"
              style={{ fontFamily: "var(--font-sans)", pointerEvents: "none" }}
            >
              {lm.name}
            </text>
          </g>
        ))}

        {/* Rider marker */}
        <g transform={`translate(${point.x}, ${point.y})`}>
          <circle r="4.8" fill="var(--amber)" opacity="0.24" />
          <circle r="2.7" fill="var(--accent)" stroke="var(--surface)" strokeWidth="0.8" />
        </g>
      </svg>

      <div className="map-caption">
        <span>
          {interactiveLandmarks
            ? "Click any Baraton landmark to move the rider pin"
            : `Live position · ${riderName}`}
        </span>
        <span className="mono">
          {lat.toFixed(4)}, {lng.toFixed(4)}
        </span>
      </div>
    </div>
  );
}
