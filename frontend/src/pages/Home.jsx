import React from "react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs, limit, query, where } from "../preview/cloud";
import axios from "../preview/localApi";
import { db } from "../preview/cloud";
import { DEFAULT_VENDORS, DELIVERY_TIERS } from "../data/catalog";
import MediaFrame from "../components/MediaFrame";

export default function Home() {
  const [vendors, setVendors] = useState(DEFAULT_VENDORS);
  const [stats, setStats] = useState({ total: 0, active: 0 });
  const [heroFailed, setHeroFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadSummary() {
      try {
        const res = await axios.get("/stats");
        if (!cancelled && res.data) {
          setStats({
            total: Number(res.data.total) || 0,
            active: Number(res.data.active) || 0
          });
        }
      } catch {
        // Keep silent defaults if backend stats request fails
      }

      try {
        const q = query(
          collection(db, "vendors"),
          where("published", "==", true),
          limit(4)
        );
        const snap = await getDocs(q);
        if (!cancelled && !snap.empty) {
          const loaded = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
          setVendors(loaded);
        }
      } catch {
        // Use bundled default partner catalog when Firestore catalog isn't seeded yet
      }
    }

    loadSummary();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="container">
      {/* Split Hero */}
      <section className="hero-split">
        <div className="hero-copy">
          <p className="hero-kicker">Baraton, Nandi County · Local boda dispatch</p>
          <h1 className="hero-title">
            Fast delivery across UEAB campus and town.
          </h1>
          <p className="hero-lead">
            Order hot meals, fresh groceries, pharmacy essentials, or custom errands
            from sample Baraton shops. Explore simulated checkout,
            and follow a simulated rider.
          </p>
          <div className="hero-actions">
            <Link to="/order" className="btn btn-primary">
              Place an order
            </Link>
            <Link to="/track" className="hero-link">
              Track delivery
            </Link>
          </div>
        </div>

        <div className="hero-media">
          {!heroFailed ? (
            <img
              src="/images/hero_baraton_rider.jpg"
              alt="Baraton Express delivery rider riding near university campus in Nandi County"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
            />
          ) : (
            <div className="media-fallback">
              <span>Baraton Express Rider Network</span>
            </div>
          )}
        </div>
      </section>

      {/* Delivery Tiers & Live Order Strip */}
      <section className="tier-strip" aria-label="Delivery pricing and status">
        {DELIVERY_TIERS.map((tier) => (
          <div key={tier.id} className="tier-cell">
            <span className="tier-cell-label">{tier.name}</span>
            <span className="tier-cell-value mono">KES {tier.fee}</span>
            <span className="tier-cell-note">{tier.eta}</span>
          </div>
        ))}
        <div className="tier-cell">
          <span className="tier-cell-label">Orders logged</span>
          <span className="tier-cell-value mono">{stats.total}</span>
          <span className="tier-cell-note tabular">
            {stats.active} active right now
          </span>
        </div>
      </section>

      {/* Partner Shops */}
      <section className="page-section">
        <div className="section-head">
          <h2>Local partner shops</h2>
          <Link to="/order" className="hero-link">
            Browse full catalog
          </Link>
        </div>

        <div className="vendor-grid">
          {vendors.map((vendor) => (
            <Link
              key={vendor.id}
              to={`/order?vendor=${encodeURIComponent(vendor.id)}`}
              className="vendor-card"
            >
              <MediaFrame
                src={vendor.imageUrl}
                alt={vendor.name}
                fallbackTitle={vendor.name}
              />
              <div className="vendor-card-body">
                <div className="meta-line">
                  <span style={{ textTransform: "capitalize" }}>
                    {vendor.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular">{vendor.prepTimeMinutes} min prep</span>
                </div>
                <h3 className="card-title">{vendor.name}</h3>
                <p className="card-desc">{vendor.description}</p>
                <div className="meta-line" style={{ marginTop: 4 }}>
                  <span className="mono">KES {vendor.deliveryFee} delivery</span>
                  <span aria-hidden="true">·</span>
                  <span>{vendor.isOpen ? "Open now" : "Closed"}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section className="page-section" style={{ paddingTop: 12 }}>
        <div className="steps-grid">
          <div className="step-block">
            <h3>01. Build your order</h3>
            <p>
              Pick items from Baraton shops, type a custom errand note, reorder a
              saved favorite, or try the fictional checkout.
            </p>
          </div>
          <div className="step-block">
            <h3>02. Sample rider pickup and tracking code</h3>
            <p>
              Every order receives a tracking code like BX-4K9M so you can watch
              status updates and rider coordinates without creating an account.
            </p>
          </div>
          <div className="step-block">
            <h3>03. Flexible local payment</h3>
            <p>
              The preview simulates payment choices; no transaction occurs at
              your hostel gate, or confirm directly with dispatch.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}