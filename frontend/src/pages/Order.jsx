import React from "react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch
} from "../preview/cloud";
import axios from "../preview/localApi";
import { MessageCircle, Minus, Plus, RotateCcw, Trash2 } from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../preview/cloud";
import { useApp } from "../context/AppContext";
import {
  BARATON_LANDMARKS,
  buildWhatsAppUrl,
  DEFAULT_CATALOG_ITEMS,
  DELIVERY_TIERS,
  generateOrderCode,
  QUICK_REORDER_PRESETS
} from "../data/catalog";
import MediaFrame from "../components/MediaFrame";

const CATEGORIES = ["all", "food", "groceries", "pharmacy", "stationery"];
const PHONE_REGEX = /^[+0-9\s\-]{7,20}$/;

export default function Order() {
  const [searchParams] = useSearchParams();
  const initialVendor = searchParams.get("vendor") || "";

  const {
    user,
    signIn,
    cart,
    cartSubtotal,
    addToCart,
    updateCartQty,
    clearCart,
    recentOrders,
    recordRecentOrder,
    showToast
  } = useApp();

  const [mode, setMode] = useState("catalog");
  const [category, setCategory] = useState("all");
  const [catalogItems, setCatalogItems] = useState(DEFAULT_CATALOG_ITEMS);
  const [searchQuery, setSearchQuery] = useState("");

  // Errand form state
  const [errandText, setErrandText] = useState("Sample package pickup");
  const [errandBudget, setErrandBudget] = useState("");

  // Checkout state
  const [tierId, setTierId] = useState("standard");
  const [customerName, setCustomerName] = useState("Sample customer");
  const [phone, setPhone] = useState("0000000000");
  const [location, setLocation] = useState("UEAB Main Gate");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cod");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [mpesaState, setMpesaState] = useState({ loading: false, text: "", type: "" });

  useEffect(() => {
    if (user?.displayName && !customerName) {
      setCustomerName(user.displayName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    async function loadCatalog() {
      try {
        const q = query(
          collection(db, "catalog_items"),
          where("published", "==", true),
          limit(40)
        );
        const snap = await getDocs(q);
        if (!cancelled && !snap.empty) {
          setCatalogItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        }
      } catch {
        // Keep bundled catalog defaults when Firestore isn't seeded
      }
    }
    loadCatalog();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredItems = useMemo(() => {
    return catalogItems.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (initialVendor && category === "all" && mode === "catalog" && !searchQuery) {
        return item.vendorId === initialVendor;
      }
      if (searchQuery.trim()) {
        const term = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(term) ||
          (item.vendorName || "").toLowerCase().includes(term) ||
          (item.description || "").toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [catalogItems, category, initialVendor, mode, searchQuery]);

  const selectedTier =
    DELIVERY_TIERS.find((t) => t.id === tierId) || DELIVERY_TIERS[0];

  const derivedItemSummary = useMemo(() => {
    if (cart.length > 0) {
      return cart.map((i) => `${i.qty}x ${i.name}`).join(", ").slice(0, 500);
    }
    return errandText.trim().slice(0, 500);
  }, [cart, errandText]);

  const subtotal =
    cart.length > 0
      ? cartSubtotal
      : Math.max(0, Number(errandBudget) || 0);

  const total = subtotal + selectedTier.fee;

  const getQtyInCart = (id) => {
    const found = cart.find((i) => i.id === id);
    return found ? found.qty : 0;
  };

  const applyPreset = (preset) => {
    setMode("errand");
    setErrandText(preset.itemSummary);
    setErrandBudget(String(preset.subtotal));
    showToast(`Loaded ${preset.label}`);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback({ type: "", text: "" });
    setMpesaState({ loading: false, text: "", type: "" });

    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    const cleanLocation = location.trim();
    const cleanSummary = derivedItemSummary;

    if (!cleanName) {
      setFeedback({ type: "error", text: "Please enter your name." });
      return;
    }
    if (!PHONE_REGEX.test(cleanPhone)) {
      setFeedback({
        type: "error",
        text: "Enter a valid phone number (e.g. 0712345678 or +254712345678)."
      });
      return;
    }
    if (cleanLocation.length < 2) {
      setFeedback({ type: "error", text: "Please enter your delivery location." });
      return;
    }
    if (!cleanSummary) {
      setFeedback({
        type: "error",
        text: "Add items from the catalog or describe your custom errand first."
      });
      return;
    }

    setSubmitting(true);
    const orderCode = generateOrderCode();
    const etaMinutes =
      selectedTier.id === "express" ? 15 : selectedTier.id === "bulk" ? 45 : 25;

    try {
      // 1. Sync to Firestore atomically if user is signed in with verified email
      let syncedToCloud = false;
      if (user && user.emailVerified) {
        try {
          const orderRef = doc(collection(db, "orders"));
          const trackingRef = doc(db, "public_tracking", orderCode);
          const batch = writeBatch(db);
          batch.set(orderRef, {
            orderCode,
            ownerId: user.uid,
            customerName: cleanName.slice(0, 100),
            phone: cleanPhone.slice(0, 20),
            location: cleanLocation.slice(0, 200),
            itemSummary: cleanSummary.slice(0, 500),
            notes: notes.trim().slice(0, 300),
            tier: selectedTier.id,
            subtotal,
            deliveryFee: selectedTier.fee,
            total,
            paymentMethod,
            paymentStatus: paymentMethod === "mpesa" ? "pending" : "unpaid",
            status: "pending",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
          batch.set(trackingRef, {
            orderCode,
            orderRefId: orderRef.id,
            status: "pending",
            tier: selectedTier.id,
            destinationArea: cleanLocation.slice(0, 120),
            itemSummary: cleanSummary.slice(0, 500),
            etaMinutes,
            lat: 0.2587,
            lng: 35.0835,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
          await batch.commit();
          syncedToCloud = true;
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, "orders");
        }
      }

      // 2. Always persist to backend API so guest tracking & server stats work seamlessly
      await axios.post("/order", {
        orderCode,
        customerName: cleanName,
        name: cleanName,
        phone: cleanPhone,
        location: cleanLocation,
        itemSummary: cleanSummary,
        item: cleanSummary,
        notes: notes.trim(),
        tier: selectedTier.id,
        subtotal,
        deliveryFee: selectedTier.fee,
        total,
        paymentMethod,
        paymentStatus: paymentMethod === "mpesa" ? "pending" : "unpaid"
      });

      const saved = {
        orderCode,
        customerName: cleanName,
        phone: cleanPhone,
        location: cleanLocation,
        itemSummary: cleanSummary,
        tier: selectedTier.name,
        deliveryFee: selectedTier.fee,
        subtotal,
        total,
        paymentMethod,
        syncedToCloud
      };

      recordRecentOrder(saved);
      setConfirmedOrder(saved);
      clearCart();
      setErrandText("");
      setErrandBudget("");
      setNotes("");
      setFeedback({
        type: "success",
        text: `Sample order ${orderCode} simulated. No dispatch was sent.${syncedToCloud ? " Synced to your account." : ""}`
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err.response?.data?.error ||
          "Could not submit your order right now. Please try again."
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleMpesaPush = async (targetPhone, targetAmount) => {
    setMpesaState({ loading: true, text: "", type: "" });
    try {
      const res = await axios.post("/mpesa", {
        phone: targetPhone || phone,
        amount: targetAmount || total
      });
      setMpesaState({
        loading: false,
        type: "success",
        text: res.data?.message || "M-Pesa STK Push sent. Check your phone."
      });
    } catch (err) {
      setMpesaState({
        loading: false,
        type: "amber",
        text:
          err.response?.data?.error ||
          "M-Pesa is not configured on this server. You can pay cash on delivery or via WhatsApp."
      });
    }
  };

  const whatsappSummary = confirmedOrder
    ? `Order ${confirmedOrder.orderCode}\nItems: ${confirmedOrder.itemSummary}\nDrop-off: ${confirmedOrder.location}\nTotal: KES ${confirmedOrder.total}\nName: ${confirmedOrder.customerName} (${confirmedOrder.phone})`
    : `Baraton Express Order\nItems: ${derivedItemSummary || "[Describe items]"}\nDrop-off: ${location || "[Hostel/Landmark]"}\nTier: ${selectedTier.name} (KES ${selectedTier.fee})\nEstimated Total: KES ${total}`;

  return (
    <div className="container">
      <div className="page-header">
        <h1>Place an order</h1>
        <p>
          Browse local partner shops, try a sample errand request, or reorder a
          recent delivery in seconds.
        </p>
      </div>

      <div className="order-layout">
        {/* Left column: modes */}
        <div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div className="segmented" role="tablist" aria-label="Ordering mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "catalog"}
                className={`seg-btn${mode === "catalog" ? " active" : ""}`}
                onClick={() => setMode("catalog")}
              >
                Shop catalog
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "errand"}
                className={`seg-btn${mode === "errand" ? " active" : ""}`}
                onClick={() => setMode("errand")}
              >
                Custom errand
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "reorder"}
                className={`seg-btn${mode === "reorder" ? " active" : ""}`}
                onClick={() => setMode("reorder")}
              >
                Quick reorder
              </button>
            </div>

            {initialVendor && mode === "catalog" && (
              <Link to="/order" className="hero-link">
                Show all vendors
              </Link>
            )}
          </div>

          {mode === "catalog" && (
            <div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                <div className="segmented" role="group" aria-label="Filter by category">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`seg-btn${category === cat ? " active" : ""}`}
                      onClick={() => setCategory(cat)}
                      style={{ textTransform: "capitalize" }}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <input
                  type="search"
                  className="input"
                  style={{ maxWidth: 260 }}
                  placeholder="Search meals or items..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search catalog items"
                />
              </div>

              {filteredItems.length === 0 ? (
                <div className="panel" style={{ marginTop: 20 }}>
                  <p style={{ margin: "0 0 12px", color: "var(--text-muted)" }}>
                    No catalog items match that filter.
                  </p>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setCategory("all");
                      setSearchQuery("");
                    }}
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="catalog-grid">
                  {filteredItems.map((item) => {
                    const qty = getQtyInCart(item.id);
                    return (
                      <div key={item.id} className="item-card">
                        <MediaFrame
                          src={item.imageUrl}
                          alt={item.name}
                          fallbackTitle={item.vendorName}
                        />
                        <div className="item-card-body">
                          <div className="meta-line">
                            <span>{item.vendorName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.unit}</span>
                          </div>
                          <h3 className="card-title">{item.name}</h3>
                          <p className="card-desc">{item.description}</p>
                          <div className="item-card-footer">
                            <span className="price-text">KES {item.price}</span>
                            {qty === 0 ? (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => addToCart(item)}
                              >
                                <Plus size={14} /> Add
                              </button>
                            ) : (
                              <div className="qty-control">
                                <button
                                  type="button"
                                  aria-label={`Remove one ${item.name}`}
                                  onClick={() => updateCartQty(item.id, -1)}
                                >
                                  <Minus size={14} />
                                </button>
                                <span>{qty}</span>
                                <button
                                  type="button"
                                  aria-label={`Add one ${item.name}`}
                                  onClick={() => updateCartQty(item.id, 1)}
                                >
                                  <Plus size={14} />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {mode === "errand" && (
            <div className="panel">
              <h2 style={{ margin: "0 0 6px", fontSize: "1.125rem" }}>
                Describe your errand
              </h2>
              <p style={{ margin: "0 0 18px", color: "var(--text-muted)", fontSize: "0.9375rem" }}>
                Tell our rider what to pick up, which shop to stop at, and any
                specific brand or quantity.
              </p>

              <div className="field">
                <label htmlFor="errand-text">Item or pickup instructions</label>
                <textarea readOnly
                  id="errand-text"
                  className="textarea"
                  placeholder="Example: Pick 2 loaves of brown bread and 1L milk from Baraton Centre shop"
                  value={errandText}
                  onChange={(e) => setErrandText(e.target.value)}
                />
              </div>

              <div className="field" style={{ maxWidth: 260 }}>
                <label htmlFor="errand-budget">Estimated item cost (KES, optional)</label>
                <input
                  id="errand-budget"
                  type="number"
                  min="0"
                  className="input mono"
                  placeholder="0"
                  value={errandBudget}
                  onChange={(e) => setErrandBudget(e.target.value)}
                />
              </div>

              <div className="notice">
                Rider confirms final shop receipt price before purchase. Delivery
                fee starts at KES {selectedTier.fee}.
              </div>
            </div>
          )}

          {mode === "reorder" && (
            <div>
              <h2 style={{ margin: "0 0 6px", fontSize: "1.125rem" }}>
                Popular campus requests
              </h2>
              <div className="preset-list">
                {QUICK_REORDER_PRESETS.map((preset) => (
                  <div key={preset.id} className="preset-row">
                    <div>
                      <div style={{ fontWeight: 600 }}>{preset.label}</div>
                      <div className="meta-line" style={{ marginTop: 2 }}>
                        <span style={{ textTransform: "capitalize" }}>{preset.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="mono">KES {preset.subtotal} est.</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => applyPreset(preset)}
                    >
                      <RotateCcw size={14} /> Use preset
                    </button>
                  </div>
                ))}
              </div>

              {recentOrders.length > 0 && (
                <div style={{ marginTop: 28 }}>
                  <h2 style={{ margin: "0 0 6px", fontSize: "1.125rem" }}>
                    Your recent orders
                  </h2>
                  <div className="preset-list">
                    {recentOrders.map((ord) => (
                      <div key={ord.orderCode} className="preset-row">
                        <div>
                          <div style={{ fontWeight: 600 }}>
                            <span className="mono">{ord.orderCode}</span>
                            <span style={{ color: "var(--text-subtle)" }}> · </span>
                            <span>{ord.location}</span>
                          </div>
                          <div className="meta-line" style={{ marginTop: 2 }}>
                            <span>{ord.itemSummary}</span>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <Link
                            to={`/track?code=${encodeURIComponent(ord.orderCode)}`}
                            className="btn btn-ghost btn-sm"
                          >
                            Track
                          </Link>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              applyPreset({
                                label: ord.orderCode,
                                itemSummary: ord.itemSummary,
                                subtotal: Math.max(0, Number(ord.total || 0) - 100)
                              })
                            }
                          >
                            Reorder
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right column: contiguous checkout */}
        <aside className="panel sticky-panel">
          {confirmedOrder ? (
            <div>
              <p className="hero-kicker" style={{ marginBottom: 4 }}>
                Sample order confirmed
              </p>
              <h2 style={{ margin: "0 0 8px", fontSize: "1.5rem" }} className="mono">
                {confirmedOrder.orderCode}
              </h2>
              <p style={{ margin: "0 0 16px", fontSize: "0.9375rem", color: "var(--text-muted)" }}>
                Sample drop-off: {confirmedOrder.location} · Total{" "}
                <strong className="mono">KES {confirmedOrder.total}</strong>
              </p>

              <div className="notice notice-success" style={{ marginBottom: 14 }}>
                {confirmedOrder.itemSummary}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <Link
                  to={`/track?code=${encodeURIComponent(confirmedOrder.orderCode)}`}
                  className="btn btn-primary"
                >
                  Track this order
                </Link>

                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled
                  onClick={() =>
                    handleMpesaPush(confirmedOrder.phone, confirmedOrder.total)
                  }
                >
                  {mpesaState.loading
                    ? "Sending STK Push..."
                    : `M-Pesa disabled (KES ${confirmedOrder.total})`}
                </button>

                <a
                  aria-disabled="true"
                  
                  
                  className="btn btn-secondary"
                >
                  <MessageCircle size={16} /> WhatsApp disabled
                </a>

                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setConfirmedOrder(null);
                    setFeedback({ type: "", text: "" });
                    setMpesaState({ loading: false, text: "", type: "" });
                  }}
                >
                  Start another order
                </button>
              </div>

              {mpesaState.text && (
                <div
                  className={`notice ${
                    mpesaState.type === "success"
                      ? "notice-success"
                      : "notice-amber"
                  }`}
                >
                  {mpesaState.text}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <h2 style={{ margin: 0, fontSize: "1.125rem" }}>Order summary</h2>
                {cart.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={clearCart}
                  >
                    <Trash2 size={14} /> Clear
                  </button>
                )}
              </div>

              {cart.length > 0 ? (
                <div className="cart-list">
                  {cart.map((item) => (
                    <div key={item.id} className="cart-row">
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 500 }}>{item.name}</div>
                        <div className="mono" style={{ fontSize: "0.75rem", color: "var(--text-subtle)" }}>
                          {item.qty} x KES {item.price}
                        </div>
                      </div>
                      <div className="qty-control">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, -1)}
                          aria-label={`Decrease ${item.name}`}
                        >
                          <Minus size={12} />
                        </button>
                        <span>{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, 1)}
                          aria-label={`Increase ${item.name}`}
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="notice" style={{ marginBottom: 14, marginTop: 0 }}>
                  {errandText.trim()
                    ? `Custom errand: ${errandText.slice(0, 90)}${errandText.length > 90 ? "..." : ""}`
                    : "Add catalog items or write a custom errand."}
                </div>
              )}

              <div className="field">
                <label htmlFor="tier-select">Delivery speed</label>
                <select
                  id="tier-select"
                  className="select"
                  value={tierId}
                  onChange={(e) => setTierId(e.target.value)}
                >
                  {DELIVERY_TIERS.map((tier) => (
                    <option key={tier.id} value={tier.id}>
                      {tier.name} — KES {tier.fee} ({tier.eta})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="cust-name">Sample name</label>
                <input
                  id="cust-name" readOnly autoComplete="off"
                  type="text"
                  className="input"
                  placeholder="Full name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="cust-phone">Sample phone (not collected)</label>
                <input
                  id="cust-phone" readOnly autoComplete="off"
                  type="tel"
                  className="input mono"
                  placeholder="0712 345 678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="cust-location">Drop-off location</label>
                <input
                  id="cust-location" readOnly autoComplete="off"
                  type="text"
                  className="input"
                  placeholder="Hostel name, room, or Baraton landmark"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  required
                />
                <div className="landmark-row">
                  {BARATON_LANDMARKS.slice(0, 4).map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      className="landmark-btn"
                      onClick={() => setLocation(lm.name)}
                    >
                      {lm.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="pay-method">Payment method</label>
                <select
                  id="pay-method"
                  className="select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="cod">Cash on Delivery (simulation)</option>
                  <option value="mpesa">M-Pesa (simulation only)</option>
                  <option value="whatsapp">WhatsApp (simulation)</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="order-notes">Rider note (optional)</label>
                <input
                  id="order-notes" readOnly autoComplete="off"
                  type="text"
                  className="input"
                  placeholder="Call at the gate, no pepper, etc."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="summary-row">
                <span>Items subtotal</span>
                <span className="mono">KES {subtotal}</span>
              </div>
              <div className="summary-row">
                <span>{selectedTier.name}</span>
                <span className="mono">KES {selectedTier.fee}</span>
              </div>
              <div className="summary-total">
                <span>Total</span>
                <span className="mono">KES {total}</span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                >
                  {submitting ? "Placing order..." : `Simulate order · KES ${total}`}
                </button>
                <a
                  aria-disabled="true"
                  
                  
                  className="btn btn-secondary"
                >
                  <MessageCircle size={16} /> WhatsApp disabled
                </a>
              </div>

              {!user && (
                <p style={{ fontSize: "0.75rem", color: "var(--text-subtle)", marginTop: 10, marginBottom: 0 }}>
                  Ordering as guest.{" "}
                  <button
                    type="button"
                    disabled
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      color: "var(--accent)",
                      textDecoration: "underline",
                      fontSize: "inherit"
                    }}
                  >
                    Google sign-in disabled
                  </button>{" "}
                  in preview.
                </p>
              )}

              {feedback.text && (
                <div
                  className={`notice ${
                    feedback.type === "error" ? "notice-error" : "notice-success"
                  }`}
                >
                  {feedback.text}
                </div>
              )}
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}