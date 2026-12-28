import React from "react";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { doc, getDoc, onSnapshot } from "../preview/cloud";
import axios from "../preview/localApi";
import { RefreshCw, Search } from "lucide-react";
import { db } from "../preview/cloud";
import { useApp } from "../context/AppContext";
import { ORDER_STEPS } from "../data/catalog";
import CampusMap from "../components/CampusMap";

const CODE_REGEX = /^BX-[A-Z0-9]{4,8}$/;

export default function Track() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { recentOrders } = useApp();

  const initialCode = (searchParams.get("code") || "").toUpperCase();
  const [viewMode, setViewMode] = useState(initialCode ? "lookup" : "lookup");
  const [codeInput, setCodeInput] = useState(initialCode);
  const [activeCode, setActiveCode] = useState(initialCode);

  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sharedRider, setSharedRider] = useState({
    lat: 0.2587,
    lng: 35.0835,
    riderName: "Sample rider",
    zone: "UEAB Main Gate"
  });

  const fetchSharedRider = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, "rider_locations", "default"));
      if (snap.exists()) {
        setSharedRider(snap.data());
        return;
      }
    } catch {
      // Fall back to backend shared rider coordinates
    }

    try {
      const res = await axios.get("/rider-location");
      if (res.data && typeof res.data.lat === "number") {
        setSharedRider(res.data);
      }
    } catch {
      // keep existing coordinates
    }
  }, []);

  const lookupOrder = useCallback(async (rawCode) => {
    const clean = String(rawCode || "").trim().toUpperCase();
    if (!CODE_REGEX.test(clean)) {
      setError("Enter a sample tracking code like BX-DEMO.");
      setTracking(null);
      return;
    }

    setLoading(true);
    setError("");
    setActiveCode(clean);
    setSearchParams({ code: clean });

    // Try Firestore public_tracking first
    try {
      const snap = await getDoc(doc(db, "public_tracking", clean));
      if (snap.exists()) {
        setTracking({ source: "cloud", ...snap.data() });
        setLoading(false);
        return;
      }
    } catch {
      // Fall back to Express backend lookup
    }

    try {
      const res = await axios.get(`/order-track/${encodeURIComponent(clean)}`);
      if (res.data) {
        setTracking({ source: "server", ...res.data });
      }
    } catch (err) {
      setTracking(null);
      setError(
        err.response?.data?.error || `No sample order found.`
      );
    } finally {
      setLoading(false);
    }
  }, [setSearchParams]);

  useEffect(() => {
    fetchSharedRider();
    if (initialCode && CODE_REGEX.test(initialCode)) {
      lookupOrder(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe cleanly to Firestore public_tracking doc when viewing a cloud order
  useEffect(() => {
    if (!activeCode || !CODE_REGEX.test(activeCode) || tracking?.source !== "cloud") {
      return undefined;
    }
    const unsub = onSnapshot(
      doc(db, "public_tracking", activeCode),
      (snap) => {
        if (snap.exists()) {
          setTracking({ source: "cloud", ...snap.data() });
        }
      },
      () => {
        // Ignore transient listener error during offline preview
      }
    );
    return unsub;
  }, [activeCode, tracking?.source]);

  const handleSubmit = (e) => {
    e.preventDefault();
    lookupOrder(codeInput);
  };

  const currentStepIndex = tracking
    ? ORDER_STEPS.findIndex((s) => s.key === tracking.status)
    : -1;

  const mapLocation =
    viewMode === "lookup" && tracking
      ? { lat: tracking.lat, lng: tracking.lng }
      : { lat: sharedRider.lat, lng: sharedRider.lng };

  const activeRiderLabel =
    viewMode === "lookup" && tracking?.riderName
      ? tracking.riderName
      : sharedRider.riderName || "Active rider";

  return (
    <div className="container">
      <div className="page-header">
        <h1>Track your delivery</h1>
        <p>
          Look up any order by its tracking code to follow every step from pickup to
          drop-off, or view the simulated shared rider map across Baraton.
        </p>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 24 }}>
        <div className="segmented" role="tablist" aria-label="Tracking mode">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "lookup"}
            className={`seg-btn${viewMode === "lookup" ? " active" : ""}`}
            onClick={() => setViewMode("lookup")}
          >
            Order lookup
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "rider"}
            className={`seg-btn${viewMode === "rider" ? " active" : ""}`}
            onClick={() => {
              setViewMode("rider");
              fetchSharedRider();
            }}
          >
            Sample rider
          </button>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            fetchSharedRider();
            if (viewMode === "lookup" && activeCode) {
              lookupOrder(activeCode);
            }
          }}
        >
          <RefreshCw size={14} /> Refresh status
        </button>
      </div>

      <div className="track-grid">
        <div>
          {viewMode === "lookup" ? (
            <div className="panel">
              <form onSubmit={handleSubmit}>
                <div className="field">
                  <label htmlFor="track-code">Order tracking code</label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      id="track-code"
                      type="text"
                      className="input mono"
                      placeholder="BX-DEMO"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    />
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={loading}
                    >
                      <Search size={16} />
                      <span>{loading ? "..." : "Find"}</span>
                    </button>
                  </div>
                </div>
              </form>

              {error && <div className="notice notice-error">{error}</div>}

              {tracking ? (
                <div style={{ marginTop: 18 }}>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, paddingBottom: 12, borderBottom: "1px solid var(--border)" }}>
                    <span className="mono" style={{ fontSize: "1.25rem", fontWeight: 700 }}>
                      {tracking.orderCode}
                    </span>
                    <span className={`status-text status-${tracking.status.replace(/\s+/g, "-")}`} style={{ textTransform: "capitalize" }}>
                      {tracking.status}
                    </span>
                  </div>

                  <div className="meta-line" style={{ marginTop: 10 }}>
                    <span>{tracking.destinationArea}</span>
                    <span aria-hidden="true">·</span>
                    <span className="mono">ETA ~{tracking.etaMinutes} min</span>
                  </div>

                  <p style={{ margin: "10px 0 4px", fontSize: "0.9375rem" }}>
                    {tracking.itemSummary}
                  </p>
                  <div className="meta-line">
                    <span>Rider: {tracking.riderName || "Pending assignment"}</span>
                  </div>

                  {tracking.status === "cancelled" ? (
                    <div className="notice notice-error" style={{ marginTop: 16 }}>
                      This order was cancelled. Place a new order anytime from the
                      Order page.
                    </div>
                  ) : (
                    <div className="timeline" aria-label="Order progress steps">
                      {ORDER_STEPS.map((step, index) => {
                        const stateClass =
                          index < currentStepIndex
                            ? "done"
                            : index === currentStepIndex
                            ? "current"
                            : "";
                        return (
                          <div key={step.key} className={`timeline-step ${stateClass}`}>
                            <div className="timeline-marker-col">
                              <span className="timeline-dot" />
                              {index < ORDER_STEPS.length - 1 && (
                                <span className="timeline-line" />
                              )}
                            </div>
                            <div>
                              <div className="timeline-label">{step.label}</div>
                              <div className="timeline-detail">{step.detail}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                !error && (
                  <p style={{ marginTop: 14, marginBottom: 0, fontSize: "0.875rem", color: "var(--text-muted)" }}>
                    Enter your order code from checkout, or{" "}
                    <Link to="/order" className="hero-link">
                      place a new order
                    </Link>{" "}
                    to generate one.
                  </p>
                )
              )}

              {recentOrders.length > 0 && (
                <div style={{ marginTop: 22, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
                  <div style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--text-subtle)", marginBottom: 8 }}>
                    Recent codes on this device
                  </div>
                  <div className="landmark-row">
                    {recentOrders.map((ord) => (
                      <button
                        key={ord.orderCode}
                        type="button"
                        className="landmark-btn mono"
                        onClick={() => {
                          setCodeInput(ord.orderCode);
                          lookupOrder(ord.orderCode);
                        }}
                      >
                        {ord.orderCode}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="panel">
              <h2 style={{ margin: "0 0 8px", fontSize: "1.125rem" }}>
                Shared Baraton rider
              </h2>
              <p style={{ margin: "0 0 16px", fontSize: "0.9375rem", color: "var(--text-muted)" }}>
                Simulated position for sample campus
                runs.
              </p>
              <div className="summary-row">
                <span>Rider</span>
                <strong>{sharedRider.riderName || "Active rider"}</strong>
              </div>
              <div className="summary-row">
                <span>Current zone</span>
                <span>{sharedRider.zone || "Baraton"}</span>
              </div>
              <div className="summary-row">
                <span>Coordinates</span>
                <span className="mono">
                  {Number(sharedRider.lat).toFixed(4)}, {Number(sharedRider.lng).toFixed(4)}
                </span>
              </div>
            </div>
          )}
        </div>

        <div>
          <CampusMap
            location={mapLocation}
            riderName={activeRiderLabel}
          />
        </div>
      </div>
    </div>
  );
}