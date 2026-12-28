import React from "react";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, Moon, Sun, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import { buildWhatsAppUrl } from "../data/catalog";

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const { theme, toggleTheme, cartCount, user, signIn, signOut } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { to: "/", label: "Home" },
    { to: "/order", label: "Order" },
    { to: "/track", label: "Track" },
    { to: "/admin", label: "Admin" }
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="container topbar-inner">
          <Link to="/" className="brand-mark" onClick={() => setMenuOpen(false)}>
            Baraton Express
          </Link>

          <nav className="nav-links" aria-label="Primary navigation">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`nav-link${pathname === item.to ? " active" : ""}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="topbar-action">
            <Link
              to="/order"
              className="btn btn-primary btn-sm"
              onClick={() => setMenuOpen(false)}
            >
              {cartCount > 0 ? `Checkout (${cartCount})` : "Order now"}
            </Link>
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Toggle navigation menu"
              style={{ marginLeft: 8 }}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </header>

      <div className={`mobile-nav${menuOpen ? " open" : ""}`}>
        {navItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={pathname === item.to ? "active" : ""}
            onClick={() => setMenuOpen(false)}
          >
            {item.label}
          </Link>
        ))}
      </div>

      <aside className="notice notice-amber" role="status" style={{margin:"8px auto",maxWidth:"1100px"}}>Public preview • fictional data only • no real orders, accounts, GPS, payments, or dispatch. Do not enter personal information.</aside><main className="main-content">{children}</main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <strong>Baraton Express</strong>
            <span> · </span>
            <span>Baraton, Nandi County</span>
            <span> · </span>
            <a
              aria-disabled="true"
              
              
              className="hero-link"
            >
              WhatsApp dispatch disabled
            </a>
          </div>

          <div className="footer-controls">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
            </button>

            {user ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={signOut}
              >
                Sign out ({user.displayName?.split(" ")[0] || "Account"})
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled
              >
                Google sign-in disabled in preview
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
