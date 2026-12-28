import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  auth,
  isAdminUser,
  signInWithGoogle,
  signOutUser
} from "../firebase";

const AppContext = createContext(null);

const CART_KEY = "bx_cart_v1";
const RECENT_KEY = "bx_recent_orders_v1";
const THEME_KEY = "bx_theme_v1";

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || "light";
    } catch {
      return "light";
    }
  });

  const [cart, setCart] = useState(() => {
    try {
      const raw = localStorage.getItem(CART_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [recentOrders, setRecentOrders] = useState(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [toastMessage, setToastMessage] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage failure
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recentOrders.slice(0, 8)));
    } catch {
      // ignore storage failure
    }
  }, [recentOrders]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const showToast = (message) => {
    setToastMessage(message);
    window.clearTimeout(window.__bxToastTimer);
    window.__bxToastTimer = window.setTimeout(() => {
      setToastMessage("");
    }, 3200);
  };

  const addToCart = (item) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        return prev.map((i) =>
          i.id === item.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [
        ...prev,
        {
          id: item.id,
          name: item.name,
          vendorName: item.vendorName || "",
          price: Number(item.price) || 0,
          qty: 1
        }
      ];
    });
    showToast(`Added ${item.name}`);
  };

  const updateCartQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const clearCart = () => setCart([]);

  const recordRecentOrder = (order) => {
    setRecentOrders((prev) => {
      const filtered = prev.filter((o) => o.orderCode !== order.orderCode);
      return [
        {
          orderCode: order.orderCode,
          itemSummary: order.itemSummary,
          total: order.total,
          location: order.location,
          createdAt: new Date().toISOString()
        },
        ...filtered
      ].slice(0, 8);
    });
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  const value = useMemo(
    () => ({
      user,
      authReady,
      isAdmin: isAdminUser(user),
      signIn: async () => {
        try {
          await signInWithGoogle();
          showToast("Signed in with Google");
        } catch (err) {
          showToast(err.message || "Google sign-in cancelled");
        }
      },
      signOut: async () => {
        await signOutUser();
        showToast("Signed out");
      },
      theme,
      toggleTheme,
      cart,
      cartCount,
      cartSubtotal,
      addToCart,
      updateCartQty,
      clearCart,
      recentOrders,
      recordRecentOrder,
      showToast
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, authReady, theme, cart, cartCount, cartSubtotal, recentOrders]
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      {toastMessage && (
        <div className="toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
