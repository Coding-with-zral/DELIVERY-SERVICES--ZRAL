import React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch
} from "../preview/cloud";
import axios from "../preview/localApi";
import { Moon, RefreshCw, Sun, UploadCloud } from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../preview/cloud";
import { useApp } from "../context/AppContext";
import {
  BARATON_LANDMARKS,
  DEFAULT_CATALOG_ITEMS,
  DEFAULT_VENDORS
} from "../data/catalog";
import CampusMap from "../components/CampusMap";

const STATUS_FILTERS = ["all", "pending", "active", "delivered", "cancelled"];
const STATUS_OPTIONS = [
  "pending",
  "confirmed",
  "picked",
  "on the way",
  "delivered",
  "cancelled"
];

export default function Admin() {
  const { user, isAdmin, signIn, theme, toggleTheme, showToast } = useApp();

  const [tab, setTab] = useState("orders");
  const [orders, setOrders] = useState([]);
  const [riders, setRiders] = useState([]);
  const [vendors, setVendors] = useState(DEFAULT_VENDORS);
  const [catalogItems, setCatalogItems] = useState(DEFAULT_CATALOG_ITEMS);
  const [riderLoc, setRiderLoc] = useState({
    lat: 0.2587,
    lng: 35.0835,
    riderName: "Sample rider",
    zone: "UEAB Main Gate"
  });

  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [syncingSeed, setSyncingSeed] = useState(false);

  // Add rider form
  const [newRiderName, setNewRiderName] = useState("Sample rider");
  const [newRiderZone, setNewRiderZone] = useState("Baraton Centre");
  const [newRiderPlate, setNewRiderPlate] = useState("DEMO-001");

  // Custom location form
  const [latInput, setLatInput] = useState("0.2587");
  const [lngInput, setLngInput] = useState("35.0835");

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [ordersRes, ridersRes, locRes] = await Promise.all([
        axios.get("/orders"),
        axios.get("/riders"),
        axios.get("/rider-location")
      ]);

      let loadedOrders = Array.isArray(ordersRes.data)
        ? ordersRes.data.map((o) => ({ ...o, source: "server" }))
        : [];
      let loadedRiders = Array.isArray(ridersRes.data) ? ridersRes.data : [];

      if (locRes.data && typeof locRes.data.lat === "number") {
        setRiderLoc(locRes.data);
        setLatInput(String(locRes.data.lat));
        setLngInput(String(locRes.data.lng));
      }

      if (isAdmin) {
        try {
          const ordSnap = await getDocs(query(collection(db, "orders"), limit(100)));
          const cloudOrders = ordSnap.docs.map((d) => ({
            _id: d.id,
            ...d.data(),
            source: "cloud"
          }));
          // Merge cloud orders ahead of backend duplicates by orderCode
          const cloudCodes = new Set(cloudOrders.map((o) => o.orderCode));
          loadedOrders = [
            ...cloudOrders,
            ...loadedOrders.filter((o) => !cloudCodes.has(o.orderCode))
          ];
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, "orders");
        }

        try {
          const riderSnap = await getDocs(query(collection(db, "riders"), limit(50)));
          if (!riderSnap.empty) {
            loadedRiders = riderSnap.docs.map((d) => ({
              _id: d.id,
              ...d.data(),
              source: "cloud"
            }));
          }
        } catch {
          // keep server riders
        }

        try {
          const vendorSnap = await getDocs(query(collection(db, "vendors"), limit(20)));
          if (!vendorSnap.empty) {
            setVendors(vendorSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
          }
          const itemSnap = await getDocs(
            query(collection(db, "catalog_items"), limit(50))
          );
          if (!itemSnap.empty) {
            setCatalogItems(itemSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
          }
        } catch {
          // keep bundled defaults
        }
      }

      setOrders(loadedOrders);
      setRiders(loadedRiders);
    } catch (err) {
      console.error("Failed to fetch admin data:", err);
      showToast("Failed to load latest dispatch queue");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleOrderPatch = async (order, patch) => {
    const id = order._id || order.orderCode;
    try {
      if (order.source === "cloud" && isAdmin) {
        const batch = writeBatch(db);
        const orderRef = doc(db, "orders", order._id);
        batch.update(orderRef, {
          ...patch,
          updatedAt: serverTimestamp()
        });
        if (order.orderCode) {
          const trackingPatch = {};
          if (patch.status) trackingPatch.status = patch.status;
          if (patch.riderId !== undefined) trackingPatch.riderId = patch.riderId;
          if (patch.riderName !== undefined) trackingPatch.riderName = patch.riderName;
          batch.update(doc(db, "public_tracking", order.orderCode), {
            ...trackingPatch,
            updatedAt: serverTimestamp()
          });
        }
        await batch.commit();
      }

      // Mirror updates to Express backend if present
      try {
        await axios.put(`/order/${encodeURIComponent(id)}`, patch);
      } catch {
        // Order may exist solely in Firestore
      }

      setOrders((prev) =>
        prev.map((o) =>
          (o._id || o.orderCode) === id ? { ...o, ...patch } : o
        )
      );
      showToast(`Updated ${order.orderCode || "order"}`);
    } catch (err) {
      if (order.source === "cloud") {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order._id}`);
      } else {
        showToast("Failed to update order");
      }
    }
  };

  const handleAddRider = async (e) => {
    e.preventDefault();
    if (!newRiderName.trim() || !newRiderPlate.trim()) return;
    const payload = {
      displayName: newRiderName.trim(),
      zone: newRiderZone.trim() || "Baraton Centre",
      vehiclePlate: newRiderPlate.trim().toUpperCase(),
      status: "available",
      lat: riderLoc.lat,
      lng: riderLoc.lng,
      activeOrderCount: 0
    };

    try {
      if (isAdmin) {
        const newRef = doc(collection(db, "riders"));
        await setDoc(newRef, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
      await axios.post("/riders", payload);
      setNewRiderName("Sample rider");
      setNewRiderPlate("DEMO-001");
      showToast(`Added rider ${payload.displayName}`);
      fetchData();
    } catch (err) {
      showToast(err.response?.data?.error || "Could not add rider");
    }
  };

  const handleRiderStatus = async (rider, status) => {
    try {
      if (rider.source === "cloud" && isAdmin) {
        await updateDoc(doc(db, "riders", rider._id), {
          status,
          updatedAt: serverTimestamp()
        });
      }
      await axios.put(`/riders/${encodeURIComponent(rider._id)}`, { status }).catch(() => {});
      setRiders((prev) =>
        prev.map((r) => (r._id === rider._id ? { ...r, status } : r))
      );
      showToast(`${rider.displayName} marked ${status}`);
    } catch {
      showToast("Failed to update rider status");
    }
  };

  const broadcastLocation = async (lat, lng, zoneLabel) => {
    const cleanLat = Number(lat);
    const cleanLng = Number(lng);
    if (Number.isNaN(cleanLat) || Number.isNaN(cleanLng)) return;

    const payload = {
      lat: cleanLat,
      lng: cleanLng,
      riderName: riderLoc.riderName || "Sample rider",
      zone: zoneLabel || riderLoc.zone || "Baraton"
    };

    try {
      await axios.post("/rider-location", payload);
      if (isAdmin) {
        await setDoc(doc(db, "rider_locations", "default"), {
          ...payload,
          updatedAt: serverTimestamp()
        });
      }
      setRiderLoc(payload);
      setLatInput(String(cleanLat));
      setLngInput(String(cleanLng));
      showToast(`Rider location updated to ${payload.zone}`);
    } catch {
      showToast("Failed to update rider coordinates");
    }
  };

  const handleSyncStarterCatalog = async () => {
    if (!isAdmin) {
      showToast("Sign in with the verified admin account to seed Firestore");
      return;
    }
    setSyncingSeed(true);
    try {
      const batch = writeBatch(db);
      DEFAULT_VENDORS.forEach((v) => {
        batch.set(doc(db, "vendors", v.id), {
          name: v.name,
          category: v.category,
          description: v.description,
          prepTimeMinutes: v.prepTimeMinutes,
          deliveryFee: v.deliveryFee,
          imageUrl: v.imageUrl,
          isOpen: v.isOpen,
          published: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      });
      DEFAULT_CATALOG_ITEMS.forEach((item) => {
        batch.set(doc(db, "catalog_items", item.id), {
          vendorId: item.vendorId,
          vendorName: item.vendorName,
          name: item.name,
          category: item.category,
          description: item.description,
          price: item.price,
          unit: item.unit,
          imageUrl: item.imageUrl,
          available: item.available,
          published: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      });
      await batch.commit();
      showToast("Synced 4 partner shops and 6 items to Firestore");
      fetchData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "vendors");
    } finally {
      setSyncingSeed(false);
    }
  };

  const kpis = useMemo(() => {
    const total = orders.length;
    const active = orders.filter((o) =>
      ["pending", "confirmed", "picked", "on the way"].includes(o.status)
    ).length;
    const delivered = orders.filter((o) => o.status === "delivered").length;
    const volume = orders
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + (Number(o.total) || Number(o.deliveryFee) || 0), 0);
    return { total, active, delivered, volume };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter === "pending" && o.status !== "pending") return false;
      if (
        statusFilter === "active" &&
        !["confirmed", "picked", "on the way"].includes(o.status)
      ) {
        return false;
      }
      if (statusFilter === "delivered" && o.status !== "delivered") return false;
      if (statusFilter === "cancelled" && o.status !== "cancelled") return false;
      if (search.trim()) {
        const term = search.toLowerCase();
        return (
          (o.orderCode || "").toLowerCase().includes(term) ||
          (o.customerName || o.name || "").toLowerCase().includes(term) ||
          (o.location || "").toLowerCase().includes(term) ||
          (o.itemSummary || o.item || "").toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  return (
    <div className="container admin-shell">
      <div className="page-header">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h1>Dispatch dashboard</h1>
            <p>
              Simulate sample orders, assign fictional riders, update simulated map
              coordinates, and maintain partner shops.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={toggleTheme}
            >
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
              <span>{theme === "dark" ? "Light console" : "Dark console"}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={fetchData}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>
      </div>

      {!isAdmin && (
        <div className="notice notice-amber" style={{ marginTop: 0, marginBottom: 24, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <span>
            {user
              ? `Signed in as ${user.email}. Cloud Firestore admin controls require the verified admin account; currently showing local dispatch queue.`
              : "Viewing fictional dispatch queue. No cloud admin access in preview."}
          </span>
          {!user && (
            <button type="button" className="btn btn-secondary btn-sm" disabled>
              Google sign-in disabled
            </button>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <section className="tier-strip" style={{ marginBottom: 28 }}>
        <div className="tier-cell">
          <span className="tier-cell-label">Total orders</span>
          <span className="tier-cell-value mono">{kpis.total}</span>
        </div>
        <div className="tier-cell">
          <span className="tier-cell-label">Active deliveries</span>
          <span className="tier-cell-value mono">{kpis.active}</span>
        </div>
        <div className="tier-cell">
          <span className="tier-cell-label">Delivered</span>
          <span className="tier-cell-value mono">{kpis.delivered}</span>
        </div>
        <div className="tier-cell">
          <span className="tier-cell-label">Order volume</span>
          <span className="tier-cell-value mono">KES {kpis.volume}</span>
        </div>
      </section>

      {/* Workspace Tabs */}
      <div className="admin-toolbar">
        <div className="segmented" role="tablist" aria-label="Admin sections">
          {[
            { id: "orders", label: "Orders" },
            { id: "riders", label: "Riders" },
            { id: "map", label: "Sample Map" },
            { id: "catalog", label: "Catalog" }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`seg-btn${tab === t.id ? " active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "orders" && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="search"
              className="input"
              style={{ width: 220 }}
              placeholder="Search code or hostel..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="segmented">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`seg-btn${statusFilter === f ? " active" : ""}`}
                  style={{ textTransform: "capitalize" }}
                  onClick={() => setStatusFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Orders Tab */}
      {tab === "orders" && (
        <div className="table-wrap">
          {loading ? (
            <div style={{ padding: 24, color: "var(--text-muted)" }}>
              Loading orders...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div style={{ padding: 32, color: "var(--text-muted)" }}>
              No orders match this view yet. New customer orders placed on the Order
              page appear here automatically.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Customer / Drop-off</th>
                  <th>Items</th>
                  <th className="text-right">Total</th>
                  <th>Rider</th>
                  <th>Payment</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr key={order._id || order.orderCode}>
                    <td>
                      <div className="mono" style={{ fontWeight: 600 }}>
                        {order.orderCode || "ORDER"}
                      </div>
                      <div className="meta-line" style={{ marginTop: 2 }}>
                        <span>{order.source === "cloud" ? "Firestore" : "Local"}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>
                        {order.customerName || order.name || "Guest"}
                      </div>
                      <div className="meta-line">
                        <span>{order.location}</span>
                        {order.phone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="mono">{order.phone}</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td style={{ maxWidth: 260 }}>
                      {order.itemSummary || order.item}
                    </td>
                    <td className="text-right mono">
                      KES {Number(order.total) || Number(order.deliveryFee) || 0}
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 140, padding: "6px 8px", fontSize: "0.8125rem" }}
                        value={order.riderId || ""}
                        onChange={(e) => {
                          const selected = riders.find((r) => r._id === e.target.value);
                          handleOrderPatch(order, {
                            riderId: selected ? selected._id : "",
                            riderName: selected ? selected.displayName : ""
                          });
                        }}
                      >
                        <option value="">Unassigned</option>
                        {riders.map((r) => (
                          <option key={r._id} value={r._id}>
                            {r.displayName}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 110, padding: "6px 8px", fontSize: "0.8125rem" }}
                        value={order.paymentStatus || "unpaid"}
                        onChange={(e) =>
                          handleOrderPatch(order, { paymentStatus: e.target.value })
                        }
                      >
                        <option value="unpaid">Unpaid</option>
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                      </select>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 130, padding: "6px 8px", fontSize: "0.8125rem" }}
                        value={order.status || "pending"}
                        onChange={(e) =>
                          handleOrderPatch(order, { status: e.target.value })
                        }
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Riders Tab */}
      {tab === "riders" && (
        <div className="admin-grid-2">
          <div className="table-wrap">
            <table className="data-table" style={{ minWidth: 520 }}>
              <thead>
                <tr>
                  <th>Rider</th>
                  <th>Zone</th>
                  <th>Plate</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {riders.map((r) => (
                  <tr key={r._id}>
                    <td style={{ fontWeight: 600 }}>{r.displayName}</td>
                    <td>{r.zone}</td>
                    <td className="mono">{r.vehiclePlate}</td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 120, padding: "6px 8px", fontSize: "0.8125rem" }}
                        value={r.status}
                        onChange={(e) => handleRiderStatus(r, e.target.value)}
                      >
                        <option value="available">available</option>
                        <option value="busy">busy</option>
                        <option value="offline">offline</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form className="panel" onSubmit={handleAddRider}>
            <h2 style={{ margin: "0 0 14px", fontSize: "1.125rem" }}>
              Add boda rider
            </h2>
            <div className="field">
              <label htmlFor="rider-name">Rider name</label>
              <input
                id="rider-name"
                type="text"
                className="input"
                placeholder="Full name"
                readOnly value={newRiderName}
                onChange={(e) => setNewRiderName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="rider-zone">Primary zone</label>
              <select
                id="rider-zone"
                className="select"
                value={newRiderZone}
                onChange={(e) => setNewRiderZone(e.target.value)}
              >
                {BARATON_LANDMARKS.map((lm) => (
                  <option key={lm.id} value={lm.name}>
                    {lm.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="rider-plate">Motorbike plate</label>
              <input
                id="rider-plate"
                type="text"
                className="input mono"
                placeholder="KMEB 123A"
                readOnly value={newRiderPlate}
                onChange={(e) => setNewRiderPlate(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
              Add rider
            </button>
          </form>
        </div>
      )}

      {/* Sample Map Broadcast Tab */}
      {tab === "map" && (
        <div className="admin-grid-2">
          <CampusMap
            location={riderLoc}
            riderName={riderLoc.riderName}
            interactiveLandmarks
            onSelectLandmark={(lm) => broadcastLocation(lm.lat, lm.lng, lm.name)}
          />

          <div className="panel">
            <h2 style={{ margin: "0 0 8px", fontSize: "1.125rem" }}>
              Simulate rider position
            </h2>
            <p style={{ margin: "0 0 16px", fontSize: "0.875rem", color: "var(--text-muted)" }}>
              Click any landmark on the map or enter exact GPS coordinates to move the
              rider marker seen by customers on the Track page.
            </p>

            <div className="field">
              <label htmlFor="loc-rider">Active rider</label>
              <select
                id="loc-rider"
                className="select"
                value={riderLoc.riderName}
                onChange={(e) =>
                  setRiderLoc((prev) => ({ ...prev, riderName: e.target.value }))
                }
              >
                {riders.map((r) => (
                  <option key={r._id} value={r.displayName}>
                    {r.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="loc-lat">Latitude</label>
              <input
                id="loc-lat"
                type="number"
                step="0.0001"
                className="input mono"
                readOnly value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="loc-lng">Longitude</label>
              <input
                id="loc-lng"
                type="number"
                step="0.0001"
                className="input mono"
                readOnly value={lngInput}
                onChange={(e) => setLngInput(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%" }}
              onClick={() => broadcastLocation(latInput, lngInput, "Sample pin")}
            >
              Update rider coordinates
            </button>

            <div className="landmark-row" style={{ marginTop: 14 }}>
              {BARATON_LANDMARKS.map((lm) => (
                <button
                  key={lm.id}
                  type="button"
                  className="landmark-btn"
                  onClick={() => broadcastLocation(lm.lat, lm.lng, lm.name)}
                >
                  {lm.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Catalog Tab */}
      {tab === "catalog" && (
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 18 }}>
            <div className="meta-line">
              <span>{vendors.length} partner shops</span>
              <span aria-hidden="true">·</span>
              <span>{catalogItems.length} menu items</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={syncingSeed || !isAdmin}
              onClick={handleSyncStarterCatalog}
            >
              <UploadCloud size={15} />
              <span>
                {syncingSeed ? "Syncing..." : "Cloud sync disabled"}
              </span>
            </button>
          </div>

          <div className="table-wrap">
            <table className="data-table" style={{ minWidth: 620 }}>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Partner shop</th>
                  <th>Category</th>
                  <th className="text-right">Price</th>
                  <th>Unit</th>
                </tr>
              </thead>
              <tbody>
                {catalogItems.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 600 }}>{item.name}</td>
                    <td>{item.vendorName}</td>
                    <td style={{ textTransform: "capitalize" }}>{item.category}</td>
                    <td className="text-right mono">KES {item.price}</td>
                    <td>{item.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}