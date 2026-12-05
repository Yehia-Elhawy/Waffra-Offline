// ═════════════════════════════════════════════════════════════════
// WAFRA (وفرة) — Full Offline Supabase-Compatible Client Shim
// Communicates 100% locally with http://localhost:3000 (server.cjs)
// ═════════════════════════════════════════════════════════════════

(function () {
  const SESSION_KEY = "sb-offline-auth-token";
  const authListeners = new Set();

  function readStoredSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.access_token ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function writeStoredSession(session) {
    try {
      if (session && session.access_token) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch (e) {}
  }

  function notifyAuthListeners(event, session) {
    authListeners.forEach((cb) => {
      try {
        cb(event, session);
      } catch (e) {
        console.warn("Auth listener error:", e);
      }
    });
  }

  function authHeaders(extra) {
    const headers = Object.assign({ "Content-Type": "application/json" }, extra || {});
    const session = readStoredSession();
    if (session && session.access_token) {
      headers["Authorization"] = "Bearer " + session.access_token;
    }
    return headers;
  }

  async function apiJson(path, body, method) {
    try {
      const opts = {
        method: method || "POST",
        headers: authHeaders()
      };
      if (opts.method !== "GET" && body !== undefined) {
        opts.body = JSON.stringify(body);
      }
      const res = await fetch(path, opts);
      const json = await res.json();
      return json;
    } catch (err) {
      return {
        data: null,
        error: { message: err && err.message ? err.message : "Local offline server unreachable." }
      };
    }
  }

  // -----------------------------------------------------------------
  // PostgREST-compatible thenable QueryBuilder
  // -----------------------------------------------------------------
  class OfflineQueryBuilder {
    constructor(table) {
      this._table = table;
      this._op = "select";
      this._select = "*";
      this._payload = null;
      this._filters = [];
      this._order = null;
      this._single = false;
      this._maybeSingle = false;
    }

    select(columns) {
      if (columns) this._select = columns;
      // Preserve insert/update/upsert/delete when chained like .insert(...).select()
      return this;
    }

    insert(payload) {
      this._op = "insert";
      this._payload = payload;
      return this;
    }

    upsert(payload) {
      this._op = "upsert";
      this._payload = payload;
      return this;
    }

    update(payload) {
      this._op = "update";
      this._payload = payload;
      return this;
    }

    delete() {
      this._op = "delete";
      return this;
    }

    eq(col, val) {
      this._filters.push({ op: "eq", col, val });
      return this;
    }

    neq(col, val) {
      this._filters.push({ op: "neq", col, val });
      return this;
    }

    in(col, vals) {
      this._filters.push({ op: "in", col, val: Array.isArray(vals) ? vals : [vals] });
      return this;
    }

    is(col, val) {
      this._filters.push({ op: "is", col, val });
      return this;
    }

    order(col, opts) {
      this._order = { col, ascending: !(opts && opts.ascending === false) };
      return this;
    }

    limit(n) {
      this._limit = Number(n);
      return this;
    }

    single() {
      this._single = true;
      return this;
    }

    maybeSingle() {
      this._maybeSingle = true;
      return this;
    }

    async _exec() {
      const res = await apiJson("/api/db", {
        table: this._table,
        op: this._op,
        select: this._select,
        payload: this._payload,
        filters: this._filters,
        order: this._order,
        single: this._single,
        maybeSingle: this._maybeSingle
      });
      if (this._limit && Array.isArray(res && res.data)) {
        res.data = res.data.slice(0, this._limit);
      }
      return res;
    }

    then(resolve, reject) {
      return this._exec().then(resolve, reject);
    }

    catch(reject) {
      return this._exec().catch(reject);
    }

    finally(cb) {
      return this._exec().finally(cb);
    }
  }

  // -----------------------------------------------------------------
  // Auth Module
  // -----------------------------------------------------------------
  const auth = {
    async getSession() {
      const stored = readStoredSession();
      if (!stored) return { data: { session: null }, error: null };
      const res = await apiJson("/api/auth/session", undefined, "GET");
      if (res && res.data && res.data.session) {
        writeStoredSession(res.data.session);
        return { data: { session: res.data.session }, error: null };
      }
      writeStoredSession(null);
      return { data: { session: null }, error: null };
    },

    async getUser() {
      const { data, error } = await this.getSession();
      return { data: { user: data && data.session ? data.session.user : null }, error };
    },

    async signInWithPassword({ email, password }) {
      const res = await apiJson("/api/auth/signin", { email, password });
      if (res && !res.error && res.data && res.data.session) {
        writeStoredSession(res.data.session);
        notifyAuthListeners("SIGNED_IN", res.data.session);
      }
      return res;
    },

    async signUp({ email, password, options }) {
      const res = await apiJson("/api/auth/signup", { email, password, options });
      if (res && !res.error && res.data && res.data.session) {
        writeStoredSession(res.data.session);
        notifyAuthListeners("SIGNED_IN", res.data.session);
      }
      return res;
    },

    async signOut() {
      await apiJson("/api/auth/signout", {});
      writeStoredSession(null);
      notifyAuthListeners("SIGNED_OUT", null);
      return { error: null };
    },

    async updateUser(attrs) {
      return await apiJson("/api/auth/update", attrs || {});
    },

    async resetPasswordForEmail() {
      return {
        data: {},
        error: { message: "Offline Mode: Password reset emails are disabled. Use demo password Wafra123! or create a new account." }
      };
    },

    async resend() {
      return { data: {}, error: null };
    },

    async signInWithOAuth() {
      return {
        data: { url: null },
        error: { message: "Offline Mode: Google OAuth requires internet. Please sign in with email & password (e.g. customer@wafra.local / Wafra123!)." }
      };
    },

    onAuthStateChange(callback) {
      if (typeof callback === "function") {
        authListeners.add(callback);
        // Fire initial state asynchronously like Supabase JS v2
        Promise.resolve().then(() => {
          const s = readStoredSession();
          try { callback("INITIAL_SESSION", s); } catch (e) {}
        });
      }
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              authListeners.delete(callback);
            }
          }
        }
      };
    }
  };

  // -----------------------------------------------------------------
  // Storage Module (Local Disk via /api/storage/* and /offline-uploads/*)
  // -----------------------------------------------------------------
  const storage = {
    from(bucket) {
      const b = String(bucket || "misc").replace(/^\/+|\/+$/g, "");
      return {
        async upload(filePath, fileOrBlob) {
          const clean = String(filePath || "").replace(/^\/+/, "");
          const headers = {};
          const session = readStoredSession();
          if (session && session.access_token) {
            headers["Authorization"] = "Bearer " + session.access_token;
          }
          if (fileOrBlob && fileOrBlob.type) {
            headers["Content-Type"] = fileOrBlob.type;
          }
          try {
            const res = await fetch("/api/storage/upload/" + encodeURIComponent(b) + "/" + clean.split("/").map(encodeURIComponent).join("/"), {
              method: "POST",
              headers,
              body: fileOrBlob
            });
            return await res.json();
          } catch (err) {
            return { data: null, error: { message: err.message || "Upload failed" } };
          }
        },

        getPublicUrl(filePath) {
          const clean = String(filePath || "").replace(/^\/+/, "");
          const origin = (typeof window !== "undefined" && window.location && window.location.origin) ? window.location.origin : "";
          return {
            data: {
              publicUrl: origin + "/offline-uploads/" + b + "/" + clean
            }
          };
        },

        async createSignedUrl(filePath) {
          const clean = String(filePath || "").replace(/^\/+/, "");
          const origin = (typeof window !== "undefined" && window.location && window.location.origin) ? window.location.origin : "";
          return {
            data: {
              signedUrl: origin + "/offline-uploads/" + b + "/" + clean
            },
            error: null
          };
        },

        async remove(paths) {
          return await apiJson("/api/storage/remove/" + encodeURIComponent(b), { paths: paths || [] });
        }
      };
    }
  };

  // -----------------------------------------------------------------
  // Global window.sb & Helper Functions
  // -----------------------------------------------------------------
  window.sb = {
    auth,
    from(table) {
      return new OfflineQueryBuilder(table);
    },
    async rpc(fnName, params) {
      return await apiJson("/api/rpc/" + encodeURIComponent(fnName), params || {});
    },
    storage,
    functions: {
      async invoke(fnName, opts) {
        return {
          data: {
            status: "offline_mock",
            function: fnName,
            body: opts && opts.body ? opts.body : null
          },
          error: null
        };
      }
    }
  };

  // User-friendly error message translator
  window.friendlyAuthError = function (err) {
    if (!err) return "";
    const m = (err.message || String(err)).toLowerCase();
    if (m.includes("failed to fetch") || m.includes("networkerror")) {
      return "Offline server not running. Please run START-WAFRA-OFFLINE.bat first.";
    }
    if (m.includes("invalid login credentials")) {
      return "Invalid email or password. Try a demo account (password: Wafra123!).";
    }
    if (m.includes("email not confirmed")) {
      return "Please confirm your email address before logging in.";
    }
    if (m.includes("user already registered")) {
      return "This email is already registered. Please log in instead.";
    }
    if (m.includes("password should be at least")) {
      return "Password must be at least 6 characters long.";
    }
    return err.message || "An unexpected error occurred. Please try again.";
  };

  // Check active session
  window.getWafraSession = async function () {
    if (!window.sb) return null;
    const { data: { session }, error } = await window.sb.auth.getSession();
    if (error || !session) return null;
    return session;
  };

  // Fetch current user profile with role
  window.getWafraUserProfile = async function () {
    const session = await window.getWafraSession();
    if (!session || !session.user) return null;

    const { data: profile, error } = await window.sb
      .from("users")
      .select("*")
      .eq("id", session.user.id)
      .single();

    if (error || !profile) {
      const u = session.user;
      const name = (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || (u.email ? u.email.split("@")[0] : "User");
      const fallbackProfile = {
        id: u.id,
        email: u.email,
        name,
        phone: u.phone || (u.user_metadata && u.user_metadata.phone) || "",
        role: "customer",
        created_at: u.created_at || new Date().toISOString(),
        is_active: true
      };
      try {
        await window.sb.from("users").upsert(fallbackProfile);
      } catch (e) {}
      return fallbackProfile;
    }

    if (!profile.created_at && session.user && session.user.created_at) {
      profile.created_at = session.user.created_at;
    }
    return profile;
  };

  // Global logout helper
  window.wafraSignOut = async function (redirectUrl = "login.html") {
    if (window.sb) {
      try {
        await window.sb.auth.signOut();
      } catch (e) {}
    }
    try {
      localStorage.removeItem("wafra_pending_profile");
    } catch (e) {}
    if (redirectUrl) {
      window.location.href = redirectUrl;
    }
  };

  // Payment helper (kept for compatibility)
  window.invokeMockPayment = async function (orderId) {
    return {
      checkout_url: "card-payment.html?order=" + encodeURIComponent(orderId),
      transaction_ref: "OFFLINE-" + orderId,
      status: "pending"
    };
  };
})();
