#!/usr/bin/env node
// =====================================================================
// WAFRA (وفرة) — Full Offline Local Server (server.cjs)
// Zero-dependency Node.js HTTP server that emulates Supabase Auth,
// PostgREST table queries (+ nested joins), all 25 Wafra RPCs, and
// Supabase Storage buckets locally on http://localhost:3000.
// =====================================================================

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");
const { createInitialDb } = require("./seed-data.cjs");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "wafra-db.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Sessions live in memory + persisted lightly in DB if needed
const sessions = new Map(); // token -> { user_id, email, created_at }

function loadDb() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDb();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
}

let db = loadDb();

function saveDb() {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf8");
}

function nextId(table) {
  db.meta.nextIds[table] = (db.meta.nextIds[table] || 1000) + 1;
  return db.meta.nextIds[table];
}

function normalizeLocation(loc) {
  return String(loc || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function getAuthUser(req) {
  const hdr = req.headers["authorization"] || "";
  const token = hdr.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const s = sessions.get(token);
  if (s) {
    const u = db.users.find((x) => x.id === s.user_id);
    if (u) return { token, user: u };
  }
  // Also accept direct user_id token format "offline:<uuid>" so reloads keep working even after server restart!
  if (token.startsWith("offline:")) {
    const uid = token.slice(8);
    const u = db.users.find((x) => x.id === uid);
    if (u) {
      sessions.set(token, { user_id: u.id, email: u.email, created_at: Date.now() });
      return { token, user: u };
    }
  }
  return null;
}

function isPartnerPro(partnerId) {
  const sub = db.business_subscriptions.find((s) => Number(s.partner_id) === Number(partnerId));
  if (!sub || sub.status !== "active") return false;
  const plan = db.subscription_plans.find((p) => p.code === sub.plan_code);
  return !!(plan && plan.tier === "pro");
}

function isPartnerSuspended(partnerId) {
  const sub = db.business_subscriptions.find((s) => Number(s.partner_id) === Number(partnerId));
  return !!(sub && sub.status === "suspended");
}

function computePartnerUsage(partnerId) {
  const sub = db.business_subscriptions.find((s) => Number(s.partner_id) === Number(partnerId));
  const countingFrom = sub && sub.counting_from ? new Date(sub.counting_from).getTime() : 0;
  const paidStatuses = new Set(["confirmed", "preparing", "ready", "completed"]);
  const paidOrders = db.orders.filter(
    (o) => Number(o.partner_id) === Number(partnerId) && paidStatuses.has(o.status) && new Date(o.created_at || 0).getTime() >= countingFrom
  );
  const paid_orders = paidOrders.length;
  const paid_sales_egp = paidOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0);

  // Surplus meals delivered in last 3 months
  const threeMonthsAgo = Date.now() - 90 * 86400000;
  const partnerDonations = db.donations.filter(
    (d) => Number(d.partner_id) === Number(partnerId) && d.donor_type === "partner" && !d.order_id && !d.forwarded_from_id && d.status === "delivered"
  );
  let surplus_meals_3m = 0;
  for (const d of partnerDonations) {
    const del = db.deliveries.find((x) => Number(x.donation_id) === Number(d.id));
    const deliveredAt = del && del.delivered_at ? new Date(del.delivered_at).getTime() : new Date(d.created_at || 0).getTime();
    if (deliveredAt >= threeMonthsAgo) {
      const items = db.donation_items.filter((i) => Number(i.donation_id) === Number(d.id));
      surplus_meals_3m += items.reduce((s, i) => s + Number(i.quantity || 0), 0);
    }
  }

  return {
    paid_orders,
    paid_sales_egp,
    surplus_meals_3m,
    orders_left: Math.max(0, 50 - paid_orders),
    egp_left: Math.max(0, 5000 - paid_sales_egp)
  };
}

function computeProDiscount(partnerId) {
  const usage = computePartnerUsage(partnerId);
  return Math.min(50, Math.floor(usage.surplus_meals_3m / 100) * 10);
}

// Nested PostgREST-style select hydration (e.g., order_items(quantity,menu_items(name)))
function hydrateRow(table, row, selectStr) {
  const out = Object.assign({}, row);
  const s = String(selectStr || "*");
  if (table === "orders") {
    if (s.includes("order_items")) {
      out.order_items = db.order_items
        .filter((oi) => Number(oi.order_id) === Number(row.id))
        .map((oi) => {
          const item = Object.assign({}, oi);
          if (s.includes("menu_items")) {
            const mi = db.menu_items.find((m) => Number(m.id) === Number(oi.menu_item_id));
            item.menu_items = mi ? { id: mi.id, name: mi.name, price: mi.price, image_url: mi.image_url } : null;
          }
          return item;
        });
    }
    if (s.includes("payments")) {
      out.payments = db.payments.filter((p) => Number(p.order_id) === Number(row.id));
    }
  }
  if (table === "donations") {
    if (s.includes("donation_items")) {
      out.donation_items = db.donation_items
        .filter((di) => Number(di.donation_id) === Number(row.id))
        .map((di) => {
          const item = Object.assign({}, di);
          if (s.includes("menu_items")) {
            const mi = db.menu_items.find((m) => Number(m.id) === Number(di.menu_item_id));
            item.menu_items = mi ? { id: mi.id, name: mi.name } : (di.item_name ? { name: di.item_name } : null);
          }
          return item;
        });
    }
    if (s.includes("deliveries")) {
      out.deliveries = db.deliveries.filter((dl) => Number(dl.donation_id) === Number(row.id));
    }
  }
  if (table === "payments" && s.includes("orders")) {
    const ord = db.orders.find((o) => Number(o.id) === Number(row.order_id));
    out.orders = ord || null;
  }
  return out;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

// =====================================================================
// RPC HANDLERS (All 25 Wafra PostgreSQL RPCs emulated faithfully)
// =====================================================================
function handleRpc(name, params, auth) {
  const user = auth ? auth.user : null;
  const isAdmin = !!(user && user.role === "admin");
  const myPartner = user ? db.partners.find((p) => p.user_id === user.id) : null;
  const myCharity = user ? db.charities.find((c) => c.user_id === user.id) : null;
  const p = params || {};

  switch (name) {
    case "wafra_public_menu": {
      const items = db.menu_items
        .filter((m) => {
          if (!m.is_available || Number(m.stock_quantity || 0) <= 0) return false;
          const partner = db.partners.find((pt) => Number(pt.id) === Number(m.partner_id));
          return partner && partner.is_verified && !isPartnerSuspended(partner.id);
        })
        .map((m) => {
          const partner = db.partners.find((pt) => Number(pt.id) === Number(m.partner_id));
          return {
            id: m.id,
            partner_id: m.partner_id,
            name: m.name,
            description: m.description || "",
            price: Number(m.price || 0),
            stock_quantity: Number(m.stock_quantity || 0),
            image_url: m.image_url || "",
            business_name: partner.business_name,
            city: partner.city || "",
            is_verified: !!partner.is_verified,
            is_pro: isPartnerPro(partner.id)
          };
        })
        .sort((a, b) => (b.is_pro ? 1 : 0) - (a.is_pro ? 1 : 0) || b.id - a.id);
      return { data: items, error: null };
    }

    case "wafra_public_partners": {
      const list = db.partners
        .filter((pt) => pt.is_verified && !isPartnerSuspended(pt.id))
        .map((pt) => {
          const avail = db.menu_items.filter(
            (m) => Number(m.partner_id) === Number(pt.id) && m.is_available && Number(m.stock_quantity || 0) > 0
          ).length;
          return {
            id: pt.id,
            business_name: pt.business_name,
            business_type: pt.business_type || "",
            business_category: pt.business_category || "",
            city: pt.city || "",
            logo_url: pt.logo_url || "",
            available_count: avail,
            is_pro: isPartnerPro(pt.id)
          };
        })
        .sort((a, b) => (b.is_pro ? 1 : 0) - (a.is_pro ? 1 : 0) || a.business_name.localeCompare(b.business_name));
      return { data: list, error: null };
    }

    case "wafra_public_charities": {
      const list = db.charities
        .filter((c) => c.is_verified)
        .map((c) => ({ id: c.id, name: c.name, city: c.city || "", address: c.address || "", description: c.description || "" }));
      return { data: list, error: null };
    }

    case "wafra_get_recommended_charities": {
      const list = db.recommended_charities.map((rc) => {
        const ch = db.charities.find((c) => Number(c.id) === Number(rc.charity_id));
        return {
          location: rc.location_label,
          location_key: rc.location_key,
          charity_id: rc.charity_id,
          charity_name: ch ? ch.name : "Unknown charity",
          charity_city: ch ? ch.city : "",
          updated_at: rc.updated_at
        };
      });
      return { data: list, error: null };
    }

    case "wafra_set_recommended_charity": {
      if (!isAdmin) return { data: null, error: { message: "Only admins can set recommended charities", code: "42501" } };
      const locLabel = String(p.p_location || "").trim();
      const locKey = normalizeLocation(locLabel);
      const cid = Number(p.p_charity_id);
      const ch = db.charities.find((c) => Number(c.id) === cid && c.is_verified);
      if (!ch) return { data: null, error: { message: "Selected charity must be verified." } };
      const existing = db.recommended_charities.find((r) => r.location_key === locKey);
      if (existing) {
        existing.charity_id = cid;
        existing.location_label = locLabel;
        existing.updated_by = user.id;
        existing.updated_at = new Date().toISOString();
      } else {
        db.recommended_charities.push({
          id: nextId("recommended_charities"),
          location_key: locKey,
          location_label: locLabel,
          charity_id: cid,
          updated_by: user.id,
          updated_at: new Date().toISOString()
        });
      }
      saveDb();
      return { data: true, error: null };
    }

    case "wafra_remove_recommended_charity": {
      if (!isAdmin) return { data: null, error: { message: "Only admins can remove recommendations", code: "42501" } };
      const key = normalizeLocation(p.p_location);
      db.recommended_charities = db.recommended_charities.filter((r) => r.location_key !== key);
      saveDb();
      return { data: true, error: null };
    }

    case "wafra_admin_create_charity": {
      if (!isAdmin) return { data: null, error: { message: "Only admins can add charities", code: "42501" } };
      const cname = String(p.p_name || "").trim();
      const ccity = String(p.p_city || "").trim();
      if (cname.length < 2 || ccity.length < 2) {
        return { data: null, error: { message: "Charity name and city are required." } };
      }
      let ownerId = null;
      const ownerEmail = String(p.p_owner_email || "").trim().toLowerCase();
      if (ownerEmail) {
        const u = db.users.find((x) => x.email.toLowerCase() === ownerEmail);
        if (!u) return { data: null, error: { message: "No user account found with email " + ownerEmail + "." } };
        ownerId = u.id;
        if (u.role !== "admin") u.role = "charity";
      }
      const row = {
        id: nextId("charities"),
        user_id: ownerId,
        name: cname,
        registration_number: String(p.p_registration_number || "").trim() || null,
        address: String(p.p_address || "").trim() || null,
        city: ccity,
        description: String(p.p_description || "").trim() || null,
        is_verified: p.p_is_verified !== false,
        created_at: new Date().toISOString()
      };
      db.charities.push(row);
      saveDb();
      return { data: row, error: null };
    }

    case "wafra_confirm_payment": {
      if (!isAdmin) return { data: null, error: { message: "Only admins can confirm payments", code: "42501" } };
      const pay = db.payments.find((x) => Number(x.id) === Number(p.payment_id));
      if (!pay) return { data: null, error: { message: "Payment not found" } };
      const ord = db.orders.find((o) => Number(o.id) === Number(pay.order_id));
      if (p.approve) {
        pay.status = "paid";
        pay.paid_at = new Date().toISOString();
        if (ord) ord.status = "confirmed";
      } else {
        pay.status = "failed";
        if (ord) ord.status = "cancelled";
      }
      saveDb();
      return { data: pay, error: null };
    }

    case "wafra_set_order_status": {
      if (!user) return { data: null, error: { message: "Authentication required", code: "42501" } };
      const ord = db.orders.find((o) => Number(o.id) === Number(p.p_order_id));
      if (!ord) return { data: null, error: { message: "Order not found" } };
      if (!isAdmin && (!myPartner || Number(ord.partner_id) !== Number(myPartner.id))) {
        return { data: null, error: { message: "Not authorized to update this order", code: "42501" } };
      }
      ord.status = String(p.p_status);
      saveDb();
      return { data: ord, error: null };
    }

    case "wafra_create_partner_donation": {
      if (!myPartner || !myPartner.is_verified) {
        return { data: null, error: { message: "Only verified partners can post surplus donations", code: "42501" } };
      }
      const items = Array.isArray(p.p_items) ? p.p_items : [];
      if (!items.length) return { data: null, error: { message: "Add at least one item to donate." } };
      let cid = p.p_charity_id ? Number(p.p_charity_id) : null;
      if (!cid && p.p_use_recommended) {
        const rec = db.recommended_charities.find((r) => r.location_key === normalizeLocation(myPartner.city));
        if (rec) cid = rec.charity_id;
      }
      const don = {
        id: nextId("donations"),
        donor_user_id: user.id,
        donor_type: "partner",
        partner_id: myPartner.id,
        charity_id: cid,
        order_id: null,
        forwarded_from_id: null,
        status: "pending",
        notes: p.p_notes || null,
        created_at: new Date().toISOString()
      };
      db.donations.push(don);
      for (const it of items) {
        const mi = it.menu_item_id ? db.menu_items.find((m) => Number(m.id) === Number(it.menu_item_id)) : null;
        const qty = Math.max(1, Number(it.quantity || 1));
        db.donation_items.push({
          id: nextId("donation_items"),
          donation_id: don.id,
          menu_item_id: mi ? mi.id : null,
          item_name: mi ? mi.name : (it.item_name || "Surplus meal"),
          quantity: qty
        });
        if (p.p_deduct_stock && mi) {
          mi.stock_quantity = Math.max(0, Number(mi.stock_quantity || 0) - qty);
        }
      }
      saveDb();
      return { data: don.id, error: null };
    }

    case "wafra_claim_open_donation": {
      if (!myCharity || !myCharity.is_verified) {
        return { data: null, error: { message: "Only verified charities can claim donations", code: "42501" } };
      }
      const don = db.donations.find((d) => Number(d.id) === Number(p.p_donation_id));
      if (!don || don.charity_id != null || don.status !== "pending") {
        return { data: null, error: { message: "Donation is no longer open." } };
      }
      don.charity_id = myCharity.id;
      don.status = "accepted";
      saveDb();
      return { data: don, error: null };
    }

    case "wafra_assign_donation_charity": {
      if (!isAdmin) return { data: null, error: { message: "Only admins can assign charities", code: "42501" } };
      const don = db.donations.find((d) => Number(d.id) === Number(p.p_donation_id));
      if (!don) return { data: null, error: { message: "Donation not found" } };
      don.charity_id = Number(p.p_charity_id);
      if (don.status === "rejected") don.status = "pending";
      saveDb();
      return { data: don, error: null };
    }

    case "wafra_set_donation_status": {
      if (!user) return { data: null, error: { message: "Authentication required", code: "42501" } };
      const don = db.donations.find((d) => Number(d.id) === Number(p.p_donation_id));
      if (!don) return { data: null, error: { message: "Donation not found" } };
      if (!isAdmin && (!myCharity || Number(don.charity_id) !== Number(myCharity.id))) {
        return { data: null, error: { message: "Not authorized to update this donation", code: "42501" } };
      }
      don.status = String(p.p_status);
      saveDb();
      return { data: don, error: null };
    }

    case "wafra_user_directory": {
      const ids = Array.isArray(p.ids) ? p.ids.map(String) : [];
      const rows = db.users
        .filter((u) => ids.includes(String(u.id)))
        .map((u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role }));
      return { data: rows, error: null };
    }

    case "wafra_partner_usage": {
      const pid = Number(p.p_partner_id || (myPartner && myPartner.id));
      return { data: [computePartnerUsage(pid)], error: null };
    }

    case "wafra_pro_discount": {
      const pid = Number(p.p_partner_id || (myPartner && myPartner.id));
      return { data: computeProDiscount(pid), error: null };
    }

    case "wafra_subscribe": {
      if (!myPartner || !myPartner.is_verified) {
        return { data: null, error: { message: "Approved partner required", code: "42501" } };
      }
      const plan = db.subscription_plans.find((pl) => pl.code === p.p_plan_code && pl.is_active);
      if (!plan) return { data: null, error: { message: "Invalid subscription plan." } };
      if (plan.tier === "pro") {
        const app = db.pro_applications.find((a) => Number(a.partner_id) === Number(myPartner.id) && a.status === "approved");
        if (!app) return { data: null, error: { message: "Your Pro application must be approved by admin first." } };
      }
      const discount = plan.tier === "pro" ? computeProDiscount(myPartner.id) : 0;
      const finalPrice = Math.round(plan.price_egp * (100 - discount)) / 100;
      const sub = db.business_subscriptions.find((s) => Number(s.partner_id) === Number(myPartner.id));
      if (sub) {
        sub.card_brand = p.p_card_brand || "Visa";
        sub.card_last4 = p.p_card_last4 || "4242";
        sub.card_exp_month = Number(p.p_card_exp_month || 12);
        sub.card_exp_year = Number(p.p_card_exp_year || 2029);
        sub.auto_renew = !!p.p_auto_renew;
      }
      const pay = {
        id: nextId("subscription_payments"),
        partner_id: myPartner.id,
        plan_code: plan.code,
        kind: "initial",
        method: "card_demo",
        base_price_egp: plan.price_egp,
        discount_percent: discount,
        final_price_egp: finalPrice,
        status: "pending",
        idempotency_key: p.p_idempotency_key || ("sub-" + Date.now()),
        card_brand: p.p_card_brand || "Visa",
        card_last4: p.p_card_last4 || "4242",
        period_start: null,
        period_end: null,
        created_at: new Date().toISOString(),
        paid_at: null,
        reviewed_by: null,
        note: null
      };
      db.subscription_payments.push(pay);
      saveDb();
      return { data: pay, error: null };
    }

    case "wafra_confirm_subscription_payment": {
      if (!isAdmin) return { data: null, error: { message: "Only admins can confirm subscription payments", code: "42501" } };
      const pay = db.subscription_payments.find((x) => Number(x.id) === Number(p.p_payment_id));
      if (!pay) return { data: null, error: { message: "Subscription payment not found" } };
      const plan = db.subscription_plans.find((pl) => pl.code === pay.plan_code);
      const sub = db.business_subscriptions.find((s) => Number(s.partner_id) === Number(pay.partner_id));
      pay.reviewed_by = user.id;
      pay.note = p.p_note || null;
      if (p.p_approve) {
        const start = new Date();
        const end = new Date(start.getTime() + (plan && plan.period === "yearly" ? 365 : 30) * 86400000);
        pay.status = "paid";
        pay.paid_at = start.toISOString();
        pay.period_start = start.toISOString();
        pay.period_end = end.toISOString();
        if (sub) {
          sub.status = "active";
          sub.plan_code = pay.plan_code;
          sub.current_period_start = start.toISOString();
          sub.current_period_end = end.toISOString();
          sub.grace_ends_at = null;
          sub.updated_at = start.toISOString();
        }
      } else {
        pay.status = "failed";
      }
      saveDb();
      return { data: pay, error: null };
    }

    case "wafra_set_auto_renew": {
      if (!myPartner) return { data: null, error: { message: "Partner required", code: "42501" } };
      const sub = db.business_subscriptions.find((s) => Number(s.partner_id) === Number(myPartner.id));
      if (sub) {
        sub.auto_renew = !!p.p_enabled;
        sub.updated_at = new Date().toISOString();
        saveDb();
      }
      return { data: true, error: null };
    }

    case "wafra_apply_for_pro": {
      if (!myPartner || !myPartner.is_verified) return { data: null, error: { message: "Verified partner required", code: "42501" } };
      const existing = db.pro_applications.find(
        (a) => Number(a.partner_id) === Number(myPartner.id) && (a.status === "pending" || a.status === "approved")
      );
      if (existing) return { data: null, error: { message: "You already have an active or pending Pro application." } };
      const usage = computePartnerUsage(myPartner.id);
      const row = {
        id: nextId("pro_applications"),
        partner_id: myPartner.id,
        status: "pending",
        surplus_meals_3m: usage.surplus_meals_3m,
        message: p.p_message || null,
        campaign_status: "not_started",
        review_note: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: new Date().toISOString()
      };
      db.pro_applications.push(row);
      saveDb();
      return { data: row, error: null };
    }

    case "wafra_withdraw_pro_application": {
      if (!myPartner) return { data: null, error: { message: "Partner required", code: "42501" } };
      const app = db.pro_applications.find(
        (a) => Number(a.partner_id) === Number(myPartner.id) && (a.status === "pending" || a.status === "approved")
      );
      if (app) {
        app.status = "withdrawn";
        saveDb();
      }
      return { data: true, error: null };
    }

    case "wafra_review_pro_application": {
      if (!isAdmin) return { data: null, error: { message: "Admin required", code: "42501" } };
      const app = db.pro_applications.find((a) => Number(a.id) === Number(p.p_id));
      if (!app) return { data: null, error: { message: "Pro application not found" } };
      app.status = p.p_approve ? "approved" : "rejected";
      app.review_note = p.p_note || null;
      if (p.p_campaign_status) app.campaign_status = p.p_campaign_status;
      app.reviewed_by = user.id;
      app.reviewed_at = new Date().toISOString();
      saveDb();
      return { data: app, error: null };
    }

    case "wafra_set_campaign_status": {
      if (!isAdmin) return { data: null, error: { message: "Admin required", code: "42501" } };
      const app = db.pro_applications.find((a) => Number(a.id) === Number(p.p_id));
      if (!app) return { data: null, error: { message: "Pro application not found" } };
      app.campaign_status = String(p.p_status);
      saveDb();
      return { data: app, error: null };
    }

    case "wafra_admin_extend_grace": {
      if (!isAdmin) return { data: null, error: { message: "Admin required", code: "42501" } };
      const sub = db.business_subscriptions.find((s) => Number(s.partner_id) === Number(p.p_partner_id));
      if (!sub) return { data: null, error: { message: "Subscription not found" } };
      const days = Math.max(1, Math.min(365, Number(p.p_days || 7)));
      const base = sub.grace_ends_at && new Date(sub.grace_ends_at).getTime() > Date.now()
        ? new Date(sub.grace_ends_at).getTime() : Date.now();
      sub.status = "grace";
      sub.grace_ends_at = new Date(base + days * 86400000).toISOString();
      sub.updated_at = new Date().toISOString();
      saveDb();
      return { data: sub.grace_ends_at, error: null };
    }

    case "wafra_admin_run_jobs":
    case "wafra_run_subscription_jobs": {
      if (name === "wafra_admin_run_jobs" && !isAdmin) {
        return { data: null, error: { message: "Admin required", code: "42501" } };
      }
      const nowMs = Date.now();
      let suspended = 0, renewed = 0, moved_to_grace = 0;
      for (const sub of db.business_subscriptions) {
        if (sub.status === "grace" && sub.grace_ends_at && new Date(sub.grace_ends_at).getTime() <= nowMs) {
          sub.status = "suspended";
          sub.updated_at = new Date().toISOString();
          suspended++;
        } else if (sub.status === "active" && sub.current_period_end && new Date(sub.current_period_end).getTime() <= nowMs) {
          if (sub.auto_renew && sub.card_last4) {
            const plan = db.subscription_plans.find((pl) => pl.code === sub.plan_code);
            const dur = plan && plan.period === "yearly" ? 365 : 30;
            const end = new Date(nowMs + dur * 86400000).toISOString();
            sub.current_period_start = new Date(nowMs).toISOString();
            sub.current_period_end = end;
            sub.updated_at = new Date().toISOString();
            renewed++;
          } else {
            sub.status = "grace";
            sub.grace_ends_at = new Date(nowMs + 7 * 86400000).toISOString();
            sub.updated_at = new Date().toISOString();
            moved_to_grace++;
          }
        }
      }
      saveDb();
      return { data: { suspended, renewed, moved_to_grace }, error: null };
    }

    default:
      return { data: null, error: { message: "Unknown offline RPC: " + name } };
  }
}

// =====================================================================
// STATIC FILE MIME TYPES
// =====================================================================
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css":  "text/css; charset=utf-8",
  ".js":   "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png":  "image/png",
  ".jpg":  "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg":  "image/svg+xml",
  ".ico":  "image/x-icon",
  ".mp4":  "video/mp4",
  ".pdf":  "application/pdf",
  ".txt":  "text/plain; charset=utf-8"
};

// =====================================================================
// MAIN HTTP SERVER
// =====================================================================
const server = http.createServer(async (req, res) => {
  try {
    const parsed = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = decodeURIComponent(parsed.pathname);

    // 1. AUTH API
    if (pathname.startsWith("/api/auth/")) {
      const action = pathname.slice("/api/auth/".length);
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      const auth = getAuthUser(req);

      if (action === "signin") {
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const cred = db.auth_credentials[email];
        if (!cred || cred.password !== password) {
          return sendJson(res, 200, { data: { user: null, session: null }, error: { message: "Invalid login credentials" } });
        }
        const u = db.users.find((x) => x.id === cred.id);
        const token = "offline:" + u.id;
        sessions.set(token, { user_id: u.id, email: u.email, created_at: Date.now() });
        const userObj = { id: u.id, email: u.email, phone: u.phone, created_at: u.created_at, user_metadata: { name: u.name, full_name: u.name, phone: u.phone, role: u.role } };
        return sendJson(res, 200, { data: { user: userObj, session: { access_token: token, user: userObj } }, error: null });
      }

      if (action === "signup") {
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        const meta = (body.options && body.options.data) || {};
        if (!email || password.length < 6) {
          return sendJson(res, 200, { data: { user: null, session: null }, error: { message: "Password should be at least 6 characters" } });
        }
        if (db.auth_credentials[email]) {
          return sendJson(res, 200, { data: { user: null, session: null }, error: { message: "User already registered" } });
        }
        const uid = crypto.randomUUID();
        const role = meta.role === "partner" ? "partner" : "customer";
        const name = meta.full_name || meta.name || email.split("@")[0];
        const created = new Date().toISOString();
        db.auth_credentials[email] = { id: uid, password };
        db.users.push({ id: uid, email, name, phone: meta.phone || "", role, is_active: true, created_at: created });
        saveDb();
        const token = "offline:" + uid;
        sessions.set(token, { user_id: uid, email, created_at: Date.now() });
        const userObj = { id: uid, email, phone: meta.phone || "", created_at: created, user_metadata: meta };
        return sendJson(res, 200, { data: { user: userObj, session: { access_token: token, user: userObj } }, error: null });
      }

      if (action === "signout") {
        if (auth) sessions.delete(auth.token);
        return sendJson(res, 200, { error: null });
      }

      if (action === "session" || action === "user") {
        if (!auth) return sendJson(res, 200, { data: { session: null, user: null }, error: null });
        const u = auth.user;
        const userObj = { id: u.id, email: u.email, phone: u.phone, created_at: u.created_at, user_metadata: { name: u.name, full_name: u.name, phone: u.phone, role: u.role } };
        return sendJson(res, 200, { data: { session: { access_token: auth.token, user: userObj }, user: userObj }, error: null });
      }

      if (action === "update") {
        if (!auth) return sendJson(res, 200, { data: { user: null }, error: { message: "Not authenticated" } });
        if (body.password && db.auth_credentials[auth.user.email]) {
          db.auth_credentials[auth.user.email].password = String(body.password);
          saveDb();
        }
        return sendJson(res, 200, { data: { user: auth.user }, error: null });
      }

      return sendJson(res, 200, { data: {}, error: null });
    }

    // 2. RPC API
    if (pathname.startsWith("/api/rpc/")) {
      const fnName = pathname.slice("/api/rpc/".length);
      const body = await readJsonBody(req);
      const auth = getAuthUser(req);
      const result = handleRpc(fnName, body, auth);
      return sendJson(res, 200, result);
    }

    // 3. GENERIC TABLE QUERY API
    if (pathname === "/api/db") {
      const body = await readJsonBody(req);
      const auth = getAuthUser(req);
      const table = String(body.table || "");
      const op = String(body.op || "select");
      const filters = Array.isArray(body.filters) ? body.filters : [];
      const orderSpec = body.order || null;
      const selectStr = body.select || "*";

      if (!Array.isArray(db[table])) {
        return sendJson(res, 200, { data: null, error: { message: "Unknown table: " + table } });
      }

      const matchesFilters = (row) => filters.every((f) => {
        const v = row[f.col];
        if (f.op === "eq") return String(v) === String(f.val);
        if (f.op === "neq") return String(v) !== String(f.val);
        if (f.op === "in") return Array.isArray(f.val) && f.val.map(String).includes(String(v));
        if (f.op === "is") return v === f.val;
        return true;
      });

      if (op === "select") {
        let rows = db[table].filter(matchesFilters).map((r) => hydrateRow(table, r, selectStr));
        if (orderSpec && orderSpec.col) {
          const asc = orderSpec.ascending !== false;
          rows.sort((a, b) => {
            const av = a[orderSpec.col], bv = b[orderSpec.col];
            if (av == null && bv == null) return 0;
            if (av == null) return asc ? 1 : -1;
            if (bv == null) return asc ? -1 : 1;
            if (av < bv) return asc ? -1 : 1;
            if (av > bv) return asc ? 1 : -1;
            return 0;
          });
        }
        if (body.single) {
          return sendJson(res, 200, rows.length ? { data: rows[0], error: null } : { data: null, error: { message: "No rows found" } });
        }
        if (body.maybeSingle) {
          return sendJson(res, 200, { data: rows[0] || null, error: null });
        }
        return sendJson(res, 200, { data: rows, error: null });
      }

      if (op === "insert" || op === "upsert") {
        const items = Array.isArray(body.payload) ? body.payload : [body.payload];
        const inserted = [];
        for (const rawItem of items) {
          const item = Object.assign({}, rawItem);
          if (table !== "users" && table !== "business_subscriptions" && item.id == null) {
            item.id = nextId(table);
          }
          if (!item.created_at && table !== "order_items" && table !== "donation_items" && table !== "payments") {
            item.created_at = new Date().toISOString();
          }

          // Server-side business rules matching PostgreSQL triggers
          if (table === "orders") {
            if (isPartnerSuspended(item.partner_id)) {
              return sendJson(res, 200, { data: null, error: { message: "This business is not taking orders right now" } });
            }
            item.status = item.status || "pending";
            item.total_amount = Number(item.total_amount || 0);
          }
          if (table === "order_items") {
            const mi = db.menu_items.find((m) => Number(m.id) === Number(item.menu_item_id));
            if (mi) item.unit_price = Number(mi.price || 0);
            db.order_items.push(item);
            const ord = db.orders.find((o) => Number(o.id) === Number(item.order_id));
            if (ord) {
              ord.total_amount = db.order_items
                .filter((oi) => Number(oi.order_id) === Number(ord.id))
                .reduce((s, oi) => s + Number(oi.unit_price || 0) * Number(oi.quantity || 1), 0);
            }
            inserted.push(item);
            continue;
          }
          if (table === "payments") {
            const ord = db.orders.find((o) => Number(o.id) === Number(item.order_id));
            if (ord) item.amount = Number(ord.total_amount || item.amount || 0);
            item.status = item.method === "cash" ? (item.status || "pending") : "pending";
            item.paid_at = null;
          }
          if (table === "partners") {
            item.is_verified = false;
            if (!db.business_subscriptions.find((s) => Number(s.partner_id) === Number(item.id))) {
              db.business_subscriptions.push({
                partner_id: item.id, status: "trial", plan_code: null,
                counting_from: new Date().toISOString(), current_period_start: null, current_period_end: null,
                grace_ends_at: null, auto_renew: false, card_brand: null, card_last4: null,
                card_exp_month: null, card_exp_year: null, updated_at: new Date().toISOString()
              });
            }
          }
          if (table === "contact_inquiries") {
            item.status = "new";
            item.updated_at = new Date().toISOString();
          }

          if (op === "upsert") {
            const pk = table === "business_subscriptions" ? "partner_id" : "id";
            const idx = db[table].findIndex((r) => String(r[pk]) === String(item[pk]));
            if (idx !== -1) db[table][idx] = Object.assign(db[table][idx], item);
            else db[table].push(item);
          } else {
            db[table].push(item);
          }
          inserted.push(item);
        }
        saveDb();
        if (body.single || body.maybeSingle) return sendJson(res, 200, { data: inserted[0] || null, error: null });
        return sendJson(res, 200, { data: inserted, error: null });
      }

      if (op === "update") {
        const updated = [];
        for (const row of db[table]) {
          if (matchesFilters(row)) {
            Object.assign(row, body.payload || {});
            updated.push(row);
          }
        }
        saveDb();
        if (body.single || body.maybeSingle) return sendJson(res, 200, { data: updated[0] || null, error: null });
        return sendJson(res, 200, { data: updated, error: null });
      }

      if (op === "delete") {
        const before = db[table].length;
        db[table] = db[table].filter((r) => !matchesFilters(r));
        saveDb();
        return sendJson(res, 200, { data: { deleted: before - db[table].length }, error: null });
      }

      return sendJson(res, 200, { data: null, error: { message: "Unsupported op: " + op } });
    }

    // 4. LOCAL STORAGE UPLOAD & SERVE API
    if (pathname.startsWith("/api/storage/upload/")) {
      const rest = pathname.slice("/api/storage/upload/".length);
      const parts = rest.split("/").filter(Boolean);
      const bucket = parts[0] || "misc";
      const fileRel = parts.slice(1).join("/").replace(/\.\./g, "");
      const dest = path.join(UPLOADS_DIR, bucket, fileRel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const buf = await readRawBody(req);
      fs.writeFileSync(dest, buf);
      return sendJson(res, 200, { data: { path: fileRel }, error: null });
    }

    if (pathname.startsWith("/api/storage/remove/")) {
      const bucket = pathname.slice("/api/storage/remove/".length);
      const body = await readJsonBody(req);
      const paths = Array.isArray(body.paths) ? body.paths : [];
      for (const p of paths) {
        const fp = path.join(UPLOADS_DIR, bucket, String(p).replace(/\.\./g, ""));
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      }
      return sendJson(res, 200, { data: paths, error: null });
    }

    if (pathname.startsWith("/offline-uploads/")) {
      const rel = pathname.slice("/offline-uploads/".length).replace(/\.\./g, "");
      const fp = path.join(UPLOADS_DIR, rel);
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        const ext = path.extname(fp).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
        return fs.createReadStream(fp).pipe(res);
      }
      res.writeHead(404);
      return res.end("File not found");
    }

    // 5. VERCEL-COMPATIBLE REDIRECTS
    if (pathname === "/find-food.html") {
      res.writeHead(301, { Location: "/explore-meals.html" });
      return res.end();
    }
    if (pathname === "/home.html") {
      res.writeHead(301, { Location: "/" });
      return res.end();
    }

    // 6. STATIC FILES
    const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "").replace(/\.\./g, "");
    const filePath = path.join(ROOT, relPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      return fs.createReadStream(filePath).pipe(res);
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 Not Found: " + pathname);
  } catch (err) {
    console.error("Server error:", err);
    sendJson(res, 500, { data: null, error: { message: err.message || "Internal server error" } });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("============================================================");
  console.log("  WAFRA (وفرة) — FULL OFFLINE EDITION IS RUNNING");
  console.log("  URL: http://localhost:" + PORT);
  console.log("  Database: " + DB_PATH);
  console.log("------------------------------------------------------------");
  console.log("  Demo Accounts (Password for all: Wafra123!):");
  console.log("    Admin:        admin@wafra.local");
  console.log("    Pro Partner:  pro@wafra.local");
  console.log("    Partner:      partner@wafra.local");
  console.log("    Charity:      charity@wafra.local");
  console.log("    Customer:     customer@wafra.local");
  console.log("============================================================");
});
