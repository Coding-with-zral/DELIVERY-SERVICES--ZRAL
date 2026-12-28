require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const axios = require("axios");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// Fail fast when MongoDB is unavailable and fall back to in-memory storage
mongoose.set("bufferCommands", false);
let dbConnected = false;

if (process.env.MONGODB_URI) {
  mongoose
    .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 3000 })
    .then(() => {
      dbConnected = true;
      console.log("MongoDB connected");
    })
    .catch((err) => {
      console.warn("MongoDB not connected — using in-memory fallback:", err.message);
    });
} else {
  console.warn("MONGODB_URI not set — using in-memory fallback for orders");
}

mongoose.connection.on("connected", () => {
  dbConnected = true;
});
mongoose.connection.on("disconnected", () => {
  dbConnected = false;
});

const OrderSchema = new mongoose.Schema(
  {
    orderCode: { type: String, index: true },
    name: String,
    customerName: String,
    location: String,
    item: String,
    itemSummary: String,
    notes: String,
    phone: String,
    tier: { type: String, default: "standard" },
    subtotal: { type: Number, default: 0 },
    deliveryFee: { type: Number, default: 100 },
    total: { type: Number, default: 100 },
    paymentMethod: { type: String, default: "cod" },
    paymentStatus: { type: String, default: "unpaid" },
    status: { type: String, default: "pending" },
    rider: { type: String, default: "" },
    riderId: { type: String, default: "" },
    riderName: { type: String, default: "" },
    etaMinutes: { type: Number, default: 25 },
    lat: { type: Number, default: 0.2587 },
    lng: { type: Number, default: 35.0835 }
  },
  { timestamps: true }
);

const Order = mongoose.model("Order", OrderSchema);

// In-memory stores used when MongoDB is offline
const memoryOrders = [];
const memoryRiders = [
  {
    _id: "rider-brian",
    displayName: "Brian Kiprop",
    zone: "UEAB Main Gate",
    status: "available",
    vehiclePlate: "KMEB 412T",
    lat: 0.2587,
    lng: 35.0835,
    activeOrderCount: 0
  },
  {
    _id: "rider-kevin",
    displayName: "Kevin Mutai",
    zone: "Baraton Centre",
    status: "available",
    vehiclePlate: "KMFC 209L",
    lat: 0.2612,
    lng: 35.0861,
    activeOrderCount: 0
  },
  {
    _id: "rider-david",
    displayName: "David Chesang",
    zone: "Women's Hostels",
    status: "busy",
    vehiclePlate: "KMDJ 884P",
    lat: 0.2564,
    lng: 35.0819,
    activeOrderCount: 1
  }
];

let riderLocation = {
  lat: 0.2587,
  lng: 35.0835,
  riderName: "Brian Kiprop",
  zone: "UEAB Main Gate",
  updatedAt: new Date().toISOString()
};

const VALID_STATUSES = new Set([
  "pending",
  "confirmed",
  "picked",
  "on the way",
  "delivered",
  "cancelled"
]);

const VALID_TIERS = new Set(["standard", "express", "bulk"]);

const isDbConnected = () => dbConnected && mongoose.connection.readyState === 1;

const generateOrderCode = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `BX-${suffix}`;
};

const sanitizeText = (val, maxLen = 200) => {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
};

const toPublicTracking = (order) => ({
  orderCode: order.orderCode,
  status: order.status,
  tier: order.tier || "standard",
  destinationArea: sanitizeText(order.location, 120),
  itemSummary: sanitizeText(order.itemSummary || order.item, 500),
  riderId: order.riderId || "",
  riderName: order.riderName || order.rider || "Unassigned",
  etaMinutes: typeof order.etaMinutes === "number" ? order.etaMinutes : 25,
  lat: typeof order.lat === "number" ? order.lat : riderLocation.lat,
  lng: typeof order.lng === "number" ? order.lng : riderLocation.lng,
  createdAt: order.createdAt || new Date().toISOString(),
  updatedAt: order.updatedAt || new Date().toISOString()
});

// Create Order
app.post("/order", async (req, res, next) => {
  try {
    const tier = VALID_TIERS.has(req.body.tier) ? req.body.tier : "standard";
    const defaultFee = tier === "express" ? 150 : tier === "bulk" ? 250 : 100;
    const subtotal = Math.max(0, Number(req.body.subtotal) || 0);
    const deliveryFee =
      typeof req.body.deliveryFee === "number" && req.body.deliveryFee >= 0
        ? req.body.deliveryFee
        : defaultFee;
    const rawCode = sanitizeText(req.body.orderCode, 11).toUpperCase();
    const orderCode = /^BX-[A-Z0-9]{4,8}$/.test(rawCode)
      ? rawCode
      : generateOrderCode();
    const now = new Date().toISOString();
    const customerName = sanitizeText(req.body.customerName || req.body.name, 100);
    const itemSummary = sanitizeText(req.body.itemSummary || req.body.item, 500);
    const location = sanitizeText(req.body.location, 200);
    const phone = sanitizeText(req.body.phone, 20);

    if (!location || !itemSummary) {
      return res.status(400).send({ error: "Location and item details are required." });
    }

    const payload = {
      orderCode,
      name: customerName,
      customerName,
      location,
      item: itemSummary,
      itemSummary,
      notes: sanitizeText(req.body.notes, 300),
      phone,
      tier,
      subtotal,
      deliveryFee,
      total: Math.max(0, subtotal + deliveryFee),
      paymentMethod: ["mpesa", "cod", "whatsapp"].includes(req.body.paymentMethod)
        ? req.body.paymentMethod
        : "cod",
      paymentStatus: ["unpaid", "pending"].includes(req.body.paymentStatus)
        ? req.body.paymentStatus
        : "unpaid",
      status: "pending",
      rider: sanitizeText(req.body.rider || "", 100),
      riderId: sanitizeText(req.body.riderId || "", 128),
      riderName: sanitizeText(req.body.riderName || "", 100),
      etaMinutes: tier === "express" ? 15 : tier === "bulk" ? 45 : 25,
      lat: riderLocation.lat,
      lng: riderLocation.lng
    };

    if (isDbConnected()) {
      const order = new Order(payload);
      await order.save();
      return res.status(201).send(order);
    }

    const order = {
      _id: crypto.randomUUID(),
      ...payload,
      createdAt: now,
      updatedAt: now
    };
    memoryOrders.unshift(order);
    res.status(201).send(order);
  } catch (err) {
    next(err);
  }
});

// Get Orders
app.get("/orders", async (req, res, next) => {
  try {
    if (isDbConnected()) {
      const orders = await Order.find().sort({ createdAt: -1 }).limit(100);
      return res.send(orders);
    }
    res.send(memoryOrders);
  } catch (err) {
    next(err);
  }
});

// Public Track Order by Code (PII-free)
app.get("/order-track/:code", async (req, res, next) => {
  try {
    const code = sanitizeText(req.params.code, 16).toUpperCase();
    if (!/^BX-[A-Z0-9]{4,8}$/.test(code)) {
      return res.status(400).send({ error: "Invalid order code format." });
    }
    if (isDbConnected()) {
      const order = await Order.findOne({ orderCode: code });
      if (!order) {
        return res.status(404).send({ error: "Order code not found." });
      }
      return res.send(toPublicTracking(order));
    }
    const order = memoryOrders.find((o) => o.orderCode === code);
    if (!order) {
      return res.status(404).send({ error: "Order code not found." });
    }
    res.send(toPublicTracking(order));
  } catch (err) {
    next(err);
  }
});

// Update order status / assignment
app.put("/order/:id", async (req, res, next) => {
  try {
    const patch = {};
    if (req.body.status !== undefined) {
      if (!VALID_STATUSES.has(req.body.status)) {
        return res.status(400).send({ error: "Invalid order status." });
      }
      patch.status = req.body.status;
    }
    if (req.body.paymentStatus && ["unpaid", "pending", "paid"].includes(req.body.paymentStatus)) {
      patch.paymentStatus = req.body.paymentStatus;
    }
    if (typeof req.body.riderId === "string") {
      patch.riderId = sanitizeText(req.body.riderId, 128);
    }
    if (typeof req.body.riderName === "string") {
      patch.riderName = sanitizeText(req.body.riderName, 100);
      patch.rider = patch.riderName;
    }
    if (typeof req.body.etaMinutes === "number" && req.body.etaMinutes >= 1 && req.body.etaMinutes <= 240) {
      patch.etaMinutes = req.body.etaMinutes;
    }
    if (typeof req.body.lat === "number" && req.body.lat >= -90 && req.body.lat <= 90) {
      patch.lat = req.body.lat;
    }
    if (typeof req.body.lng === "number" && req.body.lng >= -180 && req.body.lng <= 180) {
      patch.lng = req.body.lng;
    }

    if (isDbConnected()) {
      const updated = await Order.findByIdAndUpdate(req.params.id, patch, { new: true });
      if (!updated) {
        return res.status(404).send({ error: "Order not found." });
      }
      return res.send(updated);
    }

    const order = memoryOrders.find(
      (o) => o._id === req.params.id || o.orderCode === req.params.id
    );
    if (!order) {
      return res.status(404).send({ error: "Order not found." });
    }
    Object.assign(order, patch, { updatedAt: new Date().toISOString() });
    res.send(order);
  } catch (err) {
    next(err);
  }
});

// Riders Roster (backend fallback when admin isn't signed into Firestore)
app.get("/riders", (req, res) => {
  res.send(memoryRiders);
});

app.post("/riders", (req, res) => {
  const displayName = sanitizeText(req.body.displayName, 100);
  const zone = sanitizeText(req.body.zone, 100);
  const vehiclePlate = sanitizeText(req.body.vehiclePlate, 30);
  if (!displayName || !zone || !vehiclePlate) {
    return res.status(400).send({ error: "Name, zone, and plate are required." });
  }
  const rider = {
    _id: `rider-${crypto.randomUUID().slice(0, 8)}`,
    displayName,
    zone,
    status: ["available", "busy", "offline"].includes(req.body.status)
      ? req.body.status
      : "available",
    vehiclePlate,
    lat: typeof req.body.lat === "number" ? req.body.lat : 0.2587,
    lng: typeof req.body.lng === "number" ? req.body.lng : 35.0835,
    activeOrderCount: 0
  };
  memoryRiders.push(rider);
  res.status(201).send(rider);
});

app.put("/riders/:id", (req, res) => {
  const rider = memoryRiders.find((r) => r._id === req.params.id);
  if (!rider) {
    return res.status(404).send({ error: "Rider not found." });
  }
  if (["available", "busy", "offline"].includes(req.body.status)) {
    rider.status = req.body.status;
  }
  if (typeof req.body.zone === "string") rider.zone = sanitizeText(req.body.zone, 100);
  if (typeof req.body.lat === "number" && req.body.lat >= -90 && req.body.lat <= 90) {
    rider.lat = req.body.lat;
  }
  if (typeof req.body.lng === "number" && req.body.lng >= -180 && req.body.lng <= 180) {
    rider.lng = req.body.lng;
  }
  res.send(rider);
});

// Rider location
app.post("/rider-location", (req, res) => {
  const lat = Number(req.body.lat);
  const lng = Number(req.body.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).send({ error: "Valid lat and lng coordinates are required." });
  }
  riderLocation = {
    lat,
    lng,
    riderName: sanitizeText(req.body.riderName || riderLocation.riderName, 100),
    zone: sanitizeText(req.body.zone || riderLocation.zone, 100),
    updatedAt: new Date().toISOString()
  };
  // Also update active orders that are on the way
  memoryOrders.forEach((o) => {
    if (o.status === "on the way" || o.status === "picked") {
      o.lat = lat;
      o.lng = lng;
    }
  });
  res.send(riderLocation);
});

app.get("/rider-location", (req, res) => {
  res.send(riderLocation);
});

// Stats
app.get("/stats", async (req, res, next) => {
  try {
    const orders = isDbConnected()
      ? await Order.find().limit(500)
      : memoryOrders;
    const total = orders.length;
    const active = orders.filter((o) =>
      ["pending", "confirmed", "picked", "on the way"].includes(o.status)
    ).length;
    const delivered = orders.filter((o) => o.status === "delivered").length;
    const revenue = orders
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + (Number(o.total) || Number(o.deliveryFee) || 0), 0);
    res.send({
      total,
      active,
      delivered,
      revenue,
      storage: isDbConnected() ? "mongodb" : "memory"
    });
  } catch (err) {
    next(err);
  }
});

// M-Pesa STK Push
app.post("/mpesa", async (req, res) => {
  const { phone, amount } = req.body;
  const numericAmount = Number(amount);

  if (!phone || Number.isNaN(numericAmount) || numericAmount <= 0) {
    return res.status(400).send({ error: "Enter a valid phone number and amount." });
  }

  if (
    !process.env.MPESA_CONSUMER_KEY ||
    !process.env.MPESA_CONSUMER_SECRET ||
    !process.env.MPESA_SHORTCODE ||
    !process.env.MPESA_PASSKEY
  ) {
    return res.status(503).send({
      error: "M-Pesa credentials are not configured on this server. You can pay on delivery or via WhatsApp."
    });
  }

  try {
    const auth = Buffer.from(
      `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`
    ).toString("base64");
    const tokenRes = await axios.get(
      "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
      {
        headers: { Authorization: `Basic ${auth}` }
      }
    );
    const accessToken = tokenRes.data.access_token;

    const timestamp = new Date().toISOString().replace(/[^0-9]/g, "").slice(0, -3);
    const password = Buffer.from(
      `${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`
    ).toString("base64");

    const stkRes = await axios.post(
      "https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest",
      {
        BusinessShortCode: process.env.MPESA_SHORTCODE,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: numericAmount,
        PartyA: phone,
        PartyB: process.env.MPESA_SHORTCODE,
        PhoneNumber: phone,
        CallBackURL: `${process.env.BASE_URL || ""}/mpesa/callback`,
        AccountReference: "BaratonExpress",
        TransactionDesc: "Payment for delivery"
      },
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    );

    res.send({ message: "STK Push sent", data: stkRes.data });
  } catch (error) {
    console.error("M-Pesa error:", error.message);
    res.status(503).send({
      error: "Unable to initiate M-Pesa STK Push right now. You can choose Cash on Delivery or WhatsApp."
    });
  }
});

// M-Pesa Callback
app.post("/mpesa/callback", (req, res) => {
  console.log("M-Pesa Callback received");
  res.send("OK");
});

// Mongoose error fallback middleware
app.use((err, req, res, next) => {
  if (
    err.name === "MongooseError" ||
    err.name === "MongoNetworkError" ||
    (err.message && err.message.includes("buffering timed out"))
  ) {
    console.warn("[AI Studio] Database offline — returning mock empty response");
    if (req.method === "GET") {
      return res.json(req.path.endsWith("s") || req.path.endsWith("s/") ? [] : {});
    }
    return res
      .status(503)
      .json({ error: "Service temporarily unavailable (database offline)" });
  }
  next(err);
});

// Serve built React frontend
const frontendBuildPath = path.join(__dirname, "../frontend/build");
if (fs.existsSync(frontendBuildPath)) {
  app.use(express.static(frontendBuildPath));
  app.get("*", (req, res) => {
    res.sendFile(path.join(frontendBuildPath, "index.html"));
  });
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Baraton Express server listening on http://0.0.0.0:${PORT}`);
});