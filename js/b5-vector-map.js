/* global maplibregl, escapeHtml */
(function () {
  "use strict";

  const MAPLIBRE_VERSION = "5.24.2";
  const MAPLIBRE_JS_URL = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.js`;
  const MAPLIBRE_CSS_URL = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VERSION}/dist/maplibre-gl.css`;

  const BASEMAP_STYLES = {
    sea: {
      id: "sea",
      label: "海運",
      url: "https://tiles.openfreemap.org/styles/positron"
    },
    land: {
      id: "land",
      label: "陸運",
      url: "https://tiles.openfreemap.org/styles/liberty"
    },
    radar: {
      id: "radar",
      label: "雷達",
      url: "https://tiles.openfreemap.org/styles/dark"
    }
  };

  const REGION_VIEWS = {
    ALL: { label: "全部", center: [10, 22], zoom: 1.5 },
    EU: { label: "歐英", center: [5.5, 51.0], zoom: 4.5 },
    NA: { label: "北美", center: [-96.0, 39.0], zoom: 3.4 },
    SA: { label: "巴西", center: [-48.0, -14.0], zoom: 3.6 },
    ME: { label: "中東", center: [50.0, 25.0], zoom: 4.2 },
    ASIA: { label: "韓印", center: [99.0, 25.0], zoom: 3.4 }
  };

  const WATCHLIST_PORT_META = {
    CMB: { name: "Colombo", country: "斯里蘭卡", region: "南亞", coordinates: [79.843, 6.949] },
    KHI: { name: "Karachi", country: "巴基斯坦", region: "南亞", coordinates: [66.988, 24.847] },
    RGN: { name: "Yangon", country: "緬甸", region: "東南亞", coordinates: [96.156, 16.774] },
    PKL: { name: "Port Klang", country: "馬來西亞", region: "東南亞", coordinates: [101.39, 3.00] },
    NTL: { name: "Natal", country: "巴西", region: "中南美", coordinates: [-35.209, -5.779] },
    ARBA: { name: "Buenos Aires", country: "阿根廷", region: "中南美", coordinates: [-58.361, -34.603] },
    CLSAI: { name: "San Antonio", country: "智利", region: "中南美", coordinates: [-71.612, -33.593] },
    PECLL: { name: "Callao", country: "秘魯", region: "中南美", coordinates: [-77.147, -12.055] },
    COCTG: { name: "Cartagena", country: "哥倫比亞", region: "中南美", coordinates: [-75.533, 10.406] }
  };

  const SEARCH_ALIASES = {
    CAHAM: ["hamilton", "哈密爾頓", "漢密爾頓", "安大略", "ontario", "dofasco", "stelco", "ham"],
    CASOR: ["sorel", "sorel-tracy", "索雷爾", "qsl", "蒙特婁東"],
    CAMTR: ["montreal", "蒙特婁", "蒙特利爾"],
    CAVAN: ["vancouver", "溫哥華", "delta", "fraser"],
    USMSY: ["nola", "new orleans", "紐奧良", "新奧爾良", "密西西比", "mississippi"],
    USLAX: ["la", "lax", "long beach", "los angeles", "洛杉磯", "長堤", "美西"],
    USHOU: ["houston", "休士頓", "休斯頓", "美灣"],
    USSAV: ["savannah", "薩凡納", "美東"],
    USCMN: ["camden", "卡姆登", "nj", "new jersey"],
    BRMAO: ["manaus", "瑪瑙斯", "馬瑙斯", "亞馬遜"],
    INNSA: ["nhava sheva", "jnpt", "mumbai", "孟買", "mundra", "chennai", "kandla", "pipavav", "印度"],
    INCCU: ["kolkata", "加爾各答", "haldia"],
    BDCGP: ["chittagong", "吉大港", "孟加拉"],
    ZADUR: ["durban", "德班", "南非"],
    ZACPT: ["cape town", "開普敦"],
    KRPTK: ["pyeongtaek", "平澤", "dangjin", "唐津", "incheon", "仁川", "韓國"],
    KRPUS: ["busan", "釜山", "ulsan", "蔚山", "gwangyang", "光陽", "pohang", "浦項"]
  };

  const CATEGORY_META = {
    war: { label: "戰爭", solid: "#be123c", bg: "#fff1f2", text: "#9f1239", border: "#fda4af" },
    climate: { label: "氣候", solid: "#0369a1", bg: "#f0f9ff", text: "#075985", border: "#7dd3fc" },
    congestion: { label: "塞港", solid: "#b45309", bg: "#fffbeb", text: "#92400e", border: "#fcd34d" },
    regulatory: { label: "法規", solid: "#4338ca", bg: "#eef2ff", text: "#3730a3", border: "#a5b4fc" }
  };

  const PRIVATE_NOTES_KEY = "p15_b5_private_port_notes_v1";
  const PRIVATE_FREIGHT_KEY = "p15_b5_bulk_freight_v1";
  const KAOHSIUNG_COORDS = [120.28, 22.61];
  const BENCH_STALE_DAYS = 90;
  const ALERT_STALE_DAYS = 14;

  const state = {
    map: null,
    libPromise: null,
    dataLoaded: false,
    benchRaw: null,
    alertsRaw: [],
    ports: [],
    mills: [],
    customers: [],
    itemIndex: new Map(),
    activeStyle: "sea",
    projection: "mercator",
    region: "ALL",
    layers: {
      ports: true,
      activeCustomers: true,
      dormantCustomers: false,
      mills: false,
      rail: false,
      watchlist: false,
      arcs: false
    },
    colorMode: "barrier", // "barrier" | "uncontacted"
    sortMode: "tonnage",  // "tonnage" | "uncontacted" | "name"
    leftPanelCollapsed: null,
    selectedFeature: null,
    hoveredPopup: null,
    arcHoverPopup: null,
    pickerEl: null,
    returnState: null,
    isMobile: () => window.matchMedia && window.matchMedia("(max-width: 767px)").matches
  };

  function safeEsc(val) {
    if (typeof escapeHtml === "function") return escapeHtml(String(val ?? ""));
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function daysSince(dateStr) {
    const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (isNaN(d.getTime())) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.floor((today.getTime() - d.getTime()) / 86400000);
  }

  function normalizeSeverity(sev) {
    const s = String(sev || "info").toLowerCase().trim();
    if (s === "high" || s === "critical" || s === "red") return "critical";
    if (s === "watch" || s === "warn" || s === "warning" || s === "amber" || s === "yellow") return "watch";
    return "info";
  }

  function getPrivatePortNotes() {
    try {
      const raw = localStorage.getItem(PRIVATE_NOTES_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function savePrivatePortNote(portId, noteObj) {
    try {
      const all = getPrivatePortNotes();
      all[portId] = noteObj;
      localStorage.setItem(PRIVATE_NOTES_KEY, JSON.stringify(all));
      return true;
    } catch (_) {
      return false;
    }
  }

  function getLocalPrivateHints(portId) {
    const notes = getPrivatePortNotes();
    if (notes[portId]) return notes[portId];
    return null;
  }

  function extractCoords(obj) {
    if (!obj || typeof obj !== "object") return { lat: null, lng: null, hasCoords: false };
    let lat = obj.lat != null && obj.lat !== "" ? Number(obj.lat) : null;
    let lng = obj.lng != null && obj.lng !== "" ? Number(obj.lng) : null;
    if ((lat === null || lng === null || isNaN(lat) || isNaN(lng)) && Array.isArray(obj.coordinates) && obj.coordinates.length >= 2) {
      lng = Number(obj.coordinates[0]);
      lat = Number(obj.coordinates[1]);
    }
    const ok = lat !== null && lng !== null && !isNaN(lat) && !isNaN(lng) && isFinite(lat) && isFinite(lng);
    return { lat: ok ? lat : null, lng: ok ? lng : null, hasCoords: ok };
  }

  function numValSafe(v) {
    const n = Number(String(v == null ? "" : v).replace(/,/g, "").trim());
    return Number.isFinite(n) ? n : 0;
  }

  function haversineKm(lng1, lat1, lng2, lat2) {
    const R = 6371;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  }

  function buildGreatCircleArcLines(startLngLat, endLngLat, segments = 48) {
    const toRad = d => (d * Math.PI) / 180;
    const toDeg = r => (r * 180) / Math.PI;
    const [lon1, lat1] = [toRad(startLngLat[0]), toRad(startLngLat[1])];
    const [lon2, lat2] = [toRad(endLngLat[0]), toRad(endLngLat[1])];
    const v1 = [Math.cos(lat1) * Math.cos(lon1), Math.cos(lat1) * Math.sin(lon1), Math.sin(lat1)];
    const v2 = [Math.cos(lat2) * Math.cos(lon2), Math.cos(lat2) * Math.sin(lon2), Math.sin(lat2)];
    const dot = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
    const omega = Math.acos(dot);
    if (!Number.isFinite(omega) || omega < 1e-5) {
      return [[startLngLat, endLngLat]];
    }
    const sinO = Math.sin(omega);
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const f = i / segments;
      const a = Math.sin((1 - f) * omega) / sinO;
      const b = Math.sin(f * omega) / sinO;
      const x = a * v1[0] + b * v2[0];
      const y = a * v1[1] + b * v2[1];
      const z = a * v1[2] + b * v2[2];
      const lat = Math.atan2(z, Math.sqrt(x * x + y * y));
      const lon = Math.atan2(y, x);
      pts.push([toDeg(lon), toDeg(lat)]);
    }
    // 防換日線橫切整張地圖：跨 ±180° 經線處切分線段
    const lines = [];
    let cur = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const next = pts[i];
      if (Math.abs(next[0] - prev[0]) > 180) {
        if (cur.length >= 2) lines.push(cur);
        cur = [next];
      } else {
        cur.push(next);
      }
    }
    if (cur.length >= 2) lines.push(cur);
    return lines;
  }

  function readLocalPrivateFreightStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(PRIVATE_FREIGHT_KEY) || "null");
      if (raw && typeof raw === "object") return raw;
    } catch (_) {}
    return null;
  }

  function lookupLocalPrivateFreightText(item) {
    const store = readLocalPrivateFreightStore();
    if (!store) return "運費待查／本機私有層補登";
    const pid = String(item?.port_id || item?.port || "").toUpperCase().trim();
    const nameLow = String(item?.name || "").toLowerCase().trim();
    const overrides = store.overridesById && typeof store.overridesById === "object" ? store.overridesById : {};
    const customRows = Array.isArray(store.customRows) ? store.customRows : [];

    let hit = null;
    if (pid) {
      for (const k of Object.keys(overrides)) {
        if (k.toUpperCase().includes(pid) && overrides[k]?.latestRate != null && overrides[k]?.latestRate !== "") {
          hit = overrides[k];
          break;
        }
      }
    }
    if (!hit) {
      hit = customRows.find(r => {
        if (!r || r.latestRate == null || r.latestRate === "") return false;
        const rp = String(r.port || r.id || "").toUpperCase();
        const rl = String(r.port || r.country || "").toLowerCase();
        return (pid && rp.includes(pid)) || (nameLow && rl && (rl.includes(nameLow) || nameLow.includes(rl)));
      }) || null;
    }
    if (hit && hit.latestRate != null && hit.latestRate !== "") {
      return `本機自記約 USD ${hit.latestRate}/MT${hit.quoteDate ? `（${hit.quoteDate}）` : ""}`;
    }
    return "運費待查／本機私有層補登";
  }

  function getPublicTariffMatrixSafe() {
    if (Array.isArray(window.__EMBEDDED_DB__?.tariffMatrix) && window.__EMBEDDED_DB__.tariffMatrix.length > 0) {
      return window.__EMBEDDED_DB__.tariffMatrix;
    }
    if (Array.isArray(window.DB?.tariffMatrix)) return window.DB.tariffMatrix;
    return [];
  }

  function computeBarrierLevelForPlace(country, region) {
    const matrix = getPublicTariffMatrixSafe();
    if (!matrix.length) return "neutral";
    const cStr = String(country || "").trim();
    const rStr = String(region || "").trim();
    if (!cStr && !rStr) return "neutral";
    const matchKey = (mStr) => {
      const m = String(mStr || "").replace(/^[^\u4e00-\u9fa5A-Za-z]+/, "").trim();
      if (!m) return false;
      if (cStr && (m.includes(cStr) || cStr.includes(m))) return true;
      if (/歐盟|歐洲|德|荷|比|義|法|西/.test(cStr + " " + rStr) && /歐盟|EU/i.test(m)) return true;
      if (/英國|UK|GB/i.test(cStr + " " + rStr) && /英國|UK/i.test(m)) return true;
      if (/美國|US/i.test(cStr + " " + rStr) && /美國|US/i.test(m)) return true;
      return false;
    };
    const rows = matrix.filter(row => {
      if (!row || typeof row !== "object") return false;
      const exp = String(row.exporter || "").trim();
      return exp === "台灣" && matchKey(row.market);
    });
    if (!rows.length) return "neutral";
    let hasWarn = false;
    for (const r of rows) {
      const blob = `${r.extraTariff || ""} ${r.adRate || ""} ${r.cvdRate || ""} ${r.safeguard || ""}`;
      if (/50%|232/.test(blob)) return "red";
      const nums = (String(r.adRate || "") + " " + String(r.cvdRate || "")).match(/\d+(\.\d+)?(?=%)/g) || [];
      if (nums.some(n => Number(n) >= 25)) return "red";
      if (nums.some(n => Number(n) > 0) || /配額|TRQ|SG|防衛|調查|AD/i.test(blob)) hasWarn = true;
    }
    return hasWarn ? "yellow" : "green";
  }

  function computeCustomerRecent4qMt(customerName) {
    const cNameLow = String(customerName || "").toLowerCase().split(/[（(]/)[0].trim();
    if (!cNameLow) return null;
    const allOrders = []
      .concat(Array.isArray(window.DB?.crOrders) ? window.DB.crOrders : [])
      .concat(Array.isArray(window.DB?.esOrders) ? window.DB.esOrders : [])
      .concat(Array.isArray(window.DB?.egOrders) ? window.DB.egOrders : []);
    if (!allOrders.length) return null;
    const matched = allOrders.filter(r => {
      const oc = String(r?.customer || "").toLowerCase().trim();
      return oc && (oc.includes(cNameLow) || cNameLow.includes(oc));
    });
    if (!matched.length) return null;
    const sum = matched.reduce((s, r) =>
      s + numValSafe(r.q1_2027) + numValSafe(r.q4_2026) + numValSafe(r.q3_2026) + numValSafe(r.q2_2026), 0);
    return Number.isFinite(sum) ? sum : null;
  }

  function getStrokeColorForItem(item) {
    if (state.colorMode === "uncontacted") {
      const d = item?.uncontactedDays;
      if (d == null || !Number.isFinite(d)) return "#64748b";
      if (d > 60) return "#dc2626";
      if (d >= 30) return "#d97706";
      return "#059669";
    }
    const bl = item?.barrierLevel || "neutral";
    if (bl === "red") return "#dc2626";
    if (bl === "yellow") return "#d97706";
    if (bl === "green") return "#059669";
    return "#64748b";
  }

  function getCustomerRingRadius(recent4qMt) {
    if (recent4qMt == null || !Number.isFinite(recent4qMt) || recent4qMt <= 0) return 9;
    return Math.min(20, Math.max(9, Math.round(7.5 + Math.sqrt(recent4qMt) * 0.22)));
  }

  function getBarrierLabel(bl) {
    if (bl === "red") return { txt: "高壁壘", cls: "bg-rose-100 text-rose-900 border-rose-300" };
    if (bl === "yellow") return { txt: "警戒/配額", cls: "bg-amber-100 text-amber-950 border-amber-300" };
    if (bl === "green") return { txt: "低壁壘", cls: "bg-emerald-100 text-emerald-900 border-emerald-300" };
    return { txt: "無資料", cls: "bg-slate-100 text-slate-600 border-slate-300" };
  }

  function rebuildItemIndex() {
    const idx = new Map();
    state.ports.forEach(p => idx.set(`port:${p.port_id}`, p));
    state.customers.forEach(c => idx.set(`customer:${c.id}`, c));
    state.mills.forEach(m => idx.set(`mill:${m.id}`, m));
    state.itemIndex = idx;
  }

  function syncDbEntities() {
    const bench = state.benchRaw || {};
    const benchMills = (Array.isArray(bench.mills_hidden_by_default) ? bench.mills_hidden_by_default : []).map((m, i) => {
      const { lat, lng, hasCoords } = extractCoords(m);
      return {
        kind: "mill",
        id: `MILL-BENCH-${i}-${m.port_id || "X"}`,
        port_id: String(m.port_id || "").toUpperCase(),
        name: m.name || "鋼廠",
        country: m.country || "",
        lng,
        lat,
        hasCoords,
        process: m.process || "競爭鋼廠",
        note: m.note || "",
        search_text: [m.name, m.country, m.port_id, "mill", "鋼廠"].filter(Boolean).join(" ").toLowerCase()
      };
    });

    const rawDbMills = typeof getB5SteelMills === "function"
      ? getB5SteelMills()
      : (Array.isArray(window.DB?.steelMills) ? window.DB.steelMills : []);
    const dbMills = rawDbMills.map((m, i) => {
      const { lat, lng, hasCoords } = extractCoords(m);
      return {
        kind: "mill",
        id: `MILL-DB-${m.id || i}`,
        port_id: String(m.port_id || "").toUpperCase(),
        name: m.name || "鋼廠",
        group: m.group || "",
        country: m.country || "",
        region: m.region || "",
        lng,
        lat,
        hasCoords,
        process: m.process || "",
        capacity: m.capacity || "",
        note: m.note || "",
        search_text: [m.name, m.group, m.country, m.region, m.process, "mill", "鋼廠"].filter(Boolean).join(" ").toLowerCase()
      };
    });

    const millSeen = new Set();
    state.mills = [...benchMills, ...dbMills].filter(m => {
      const k = String(m.name || "").trim().toLowerCase();
      if (!k || millSeen.has(k)) return false;
      millSeen.add(k);
      return true;
    });

    // Match B-1 renderCustomers() schema exactly; keep customers WITHOUT coords in searchable index
    const dbCustomers = Array.isArray(window.DB?.customers) ? window.DB.customers : [];
    state.customers = dbCustomers.map((c, i) => {
      const { lat, lng, hasCoords } = extractCoords(c);
      const st = String(c.status || c.stage || c.type || "").toLowerCase();
      const isDormant = /休眠|結案|dormant|closed|inactive|暫停|流失/.test(st);
      const name = c.name || c.company || `客戶 ${i + 1}`;
      const grades = Array.isArray(c.grades)
        ? c.grades.join(" ")
        : String(c.grades || c.products || c.annualDemand || "");
      const contactsText = Array.isArray(c.contacts)
        ? c.contacts.map(ct => [ct?.name, ct?.title, ct?.email].filter(Boolean).join(" ")).join(" ")
        : "";
      const logs = Array.isArray(c.interactions) ? c.interactions : [];
      const latestLog = logs.length > 0 ? logs[0] : null;
      const summary = c.latestSummary || (latestLog && latestLog.summary) || c.note || c.summary || "";
      const visitDate = c.visitDate || (latestLog && latestLog.date) || "";
      const uncontactedDays = visitDate ? daysSince(visitDate) : null;
      const recent4qMt = computeCustomerRecent4qMt(name);
      const barrierLevel = computeBarrierLevelForPlace(c.country || "", c.region || "");
      return {
        kind: "customer",
        id: `CUST-${c.id || i}`,
        rawId: c.id || "",
        b1Index: i,
        name,
        group: c.group || "",
        shortName: c.shortName || "",
        country: c.country || "",
        region: c.region || "",
        city: c.city || "",
        type: c.type || "",
        annualDemand: c.annualDemand || "",
        port: c.port || c.dischargePort || "",
        grades,
        status: c.status || c.stage || (isDormant ? "休眠" : "進行中"),
        is_dormant: isDormant,
        visitDate,
        uncontactedDays: (uncontactedDays !== null && Number.isFinite(uncontactedDays) && uncontactedDays >= 0) ? uncontactedDays : null,
        recent4qMt,
        barrierLevel,
        note: summary,
        lng,
        lat,
        hasCoords,
        search_text: [
          c.id, name, c.company, c.shortName, c.group,
          Array.isArray(c.aliases) ? c.aliases.join(" ") : c.aliases,
          c.country, c.region, c.city, c.port, c.dischargePort,
          c.type, c.annualDemand, grades, c.status, c.stage,
          summary, contactsText, "customer", "客戶"
        ].filter(Boolean).join(" ").toLowerCase()
      };
    });

    rebuildItemIndex();
  }

  async function loadPortBenchAndAlerts() {
    let bench = { rules: { stale_days_threshold: BENCH_STALE_DAYS, dynamic_alert_stale_days: ALERT_STALE_DAYS }, ports: [], mills_hidden_by_default: [], watchlist_ports: [] };
    try {
      const r = await fetch(`./data/freight_bench.json?v=20261230-b5r3`, { cache: "no-store" });
      if (r.ok) bench = await r.json();
    } catch (err) {
      console.error("[B-5 Map] 讀取 freight_bench.json 失敗:", err);
    }

    let alerts = [];
    try {
      const r2 = await fetch(`./data/muse_port_alerts.json?t=${Date.now()}`, { cache: "no-store" });
      if (r2.ok) {
        const j = await r2.json();
        alerts = Array.isArray(j?.alerts) ? j.alerts : (Array.isArray(j) ? j : []);
      }
    } catch (err) {
      console.error("[B-5 Map] 讀取 muse_port_alerts.json 失敗:", err);
      alerts = [];
    }

    state.benchRaw = bench;
    state.alertsRaw = alerts;

    const benchStaleLimit = Number(bench?.rules?.stale_days_threshold) || BENCH_STALE_DAYS;
    const alertStaleLimit = Number(bench?.rules?.dynamic_alert_stale_days) || ALERT_STALE_DAYS;

    const alertsByPort = new Map();
    alerts.forEach(a => {
      if (!a || !a.port_id) return;
      const pid = String(a.port_id).trim().toUpperCase();
      const age = daysSince(a.as_of);
      const isStale = age === null || age > alertStaleLimit;
      const status = String(a.status || "active").toLowerCase();
      const norm = {
        port_id: pid,
        category: String(a.category || "regulatory").toLowerCase(),
        severity: normalizeSeverity(a.severity),
        title: String(a.title || ""),
        summary: String(a.summary || ""),
        as_of: String(a.as_of || ""),
        age_days: age,
        is_stale: isStale,
        source_name: String(a.source_name || ""),
        source_url: String(a.source_url || ""),
        status
      };
      if (!alertsByPort.has(pid)) alertsByPort.set(pid, []);
      alertsByPort.get(pid).push(norm);
    });

    const basePorts = (Array.isArray(bench.ports) ? bench.ports : []).map(p => {
      const pid = String(p.port_id || "").toUpperCase();
      const coords = Array.isArray(p.coordinates) && p.coordinates.length === 2 ? p.coordinates : [0, 0];
      const benchAge = daysSince(p.as_of);
      const benchStale = benchAge === null || benchAge > benchStaleLimit;
      const portAlerts = alertsByPort.get(pid) || [];
      const activeFreshAlerts = portAlerts.filter(a => a.status === "active" && !a.is_stale);
      const staleAlerts = portAlerts.filter(a => a.status === "active" && a.is_stale);

      // Determine effective status severity
      let effSeverity = normalizeSeverity(p.severity);
      let hasDynamicCritical = false;
      let hasDynamicWatch = false;
      activeFreshAlerts.forEach(a => {
        if (a.severity === "critical") hasDynamicCritical = true;
        if (a.severity === "watch") hasDynamicWatch = true;
      });
      if (hasDynamicCritical) effSeverity = "critical";
      else if (hasDynamicWatch && effSeverity !== "critical") effSeverity = "watch";
      else if (benchStale && !hasDynamicCritical && !hasDynamicWatch) effSeverity = "stale";

      const dynBanner = activeFreshAlerts.find(a => a.severity === "critical") || activeFreshAlerts[0] || null;
      const seasonalWindows = Array.isArray(p.seasonal_windows) ? p.seasonal_windows : [];
      const tags = Array.isArray(p.tags) ? p.tags.map(t => String(t).toLowerCase()).slice(0, 4) : [];
      activeFreshAlerts.forEach(a => {
        if (CATEGORY_META[a.category] && !tags.includes(a.category) && tags.length < 4) tags.push(a.category);
      });

      return {
        kind: "port",
        id: pid,
        port_id: pid,
        name: p.name || pid,
        region: p.region || "",
        country: p.country || "",
        lng: Number(coords[0]),
        lat: Number(coords[1]),
        severity: effSeverity,
        base_severity: normalizeSeverity(p.severity),
        bench_stale: benchStale,
        bench_age: benchAge,
        as_of: p.as_of || "",
        tags: tags.slice(0, 4),
        active_alert_cats: Array.from(new Set(activeFreshAlerts.map(a => a.category))),
        alert_banner: dynBanner ? `${dynBanner.title || dynBanner.summary}` : (p.alert_banner || ""),
        banner_source: dynBanner ? `${dynBanner.source_name || "動態通報"} ${dynBanner.as_of}` : (p.as_of ? `基準 ${p.as_of}` : ""),
        notes: p.notes || "",
        seasonal_windows: seasonalWindows,
        dynamic_alerts: portAlerts,
        stale_alerts: staleAlerts,
        is_watchlist: false,
        barrierLevel: computeBarrierLevelForPlace(p.country || "", p.region || ""),
        uncontactedDays: null,
        recent4qMt: null,
        search_text: [
          pid, p.name, p.region, p.country, p.notes, p.alert_banner,
          ...(SEARCH_ALIASES[pid] || [])
        ].filter(Boolean).join(" ").toLowerCase()
      };
    });

    const watchIds = Array.isArray(bench.watchlist_ports) ? bench.watchlist_ports : [];
    const watchPorts = watchIds
      .map(id => {
        const pid = String(id).toUpperCase();
        const m = WATCHLIST_PORT_META[pid];
        if (!m || basePorts.some(bp => bp.port_id === pid)) return null;
        return {
          kind: "port",
          id: pid,
          port_id: pid,
          name: `${m.name}（觀察港）`,
          region: m.region,
          country: m.country,
          lng: m.coordinates[0],
          lat: m.coordinates[1],
          severity: "stale",
          base_severity: "info",
          bench_stale: false,
          bench_age: 0,
          as_of: bench.generated_at || "",
          tags: [],
          active_alert_cats: [],
          alert_banner: "觀察清單港口（預設隱藏，可搜尋開啟）",
          banner_source: "",
          notes: "watchlist_ports 備援觀察點位。",
          seasonal_windows: [],
          dynamic_alerts: alertsByPort.get(pid) || [],
          stale_alerts: [],
          is_watchlist: true,
          barrierLevel: computeBarrierLevelForPlace(m.country || "", m.region || ""),
          uncontactedDays: null,
          recent4qMt: null,
          search_text: [pid, m.name, m.country, m.region, "watchlist", "觀察港"].join(" ").toLowerCase()
        };
      })
      .filter(Boolean);

    state.ports = [...basePorts, ...watchPorts];
    syncDbEntities();
    state.dataLoaded = true;
    return { ports: state.ports, alerts: state.alertsRaw };
  }

  function getActiveCriticalPortAlerts() {
    const out = [];
    const seen = new Set();
    const limit = Number(state.benchRaw?.rules?.dynamic_alert_stale_days) || ALERT_STALE_DAYS;
    (state.alertsRaw || []).forEach(a => {
      if (!a || !a.port_id) return;
      const status = String(a.status || "active").toLowerCase();
      if (status !== "active") return;
      const sev = normalizeSeverity(a.severity);
      if (sev !== "critical") return;
      const age = daysSince(a.as_of);
      if (age === null || age > limit) return;
      const pid = String(a.port_id).toUpperCase();
      const key = `${pid}:${a.title || a.summary}`;
      if (seen.has(key)) return;
      seen.add(key);
      const port = state.ports.find(p => p.port_id === pid);
      out.push({
        port_id: pid,
        port_name: port?.name || pid,
        category: a.category || "regulatory",
        severity: sev,
        title: a.title || a.summary || "港口重大風險通報",
        summary: a.summary || "",
        as_of: a.as_of || "",
        source_name: a.source_name || "",
        source_url: a.source_url || ""
      });
    });
    return out;
  }

  function ensureMapLibreLoaded() {
    if (window.maplibregl && typeof window.maplibregl.Map === "function") {
      return Promise.resolve(window.maplibregl);
    }
    if (state.libPromise) return state.libPromise;
    state.libPromise = new Promise((resolve, reject) => {
      if (!document.querySelector(`link[data-b5-maplibre-css="1"]`)) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = MAPLIBRE_CSS_URL;
        link.setAttribute("data-b5-maplibre-css", "1");
        document.head.appendChild(link);
      }
      const existing = document.querySelector(`script[data-b5-maplibre-js="1"]`);
      if (existing) {
        existing.addEventListener("load", () => window.maplibregl ? resolve(window.maplibregl) : reject(new Error("maplibregl missing")));
        existing.addEventListener("error", () => reject(new Error("MapLibre CDN 載入失敗")));
        return;
      }
      const script = document.createElement("script");
      script.src = MAPLIBRE_JS_URL;
      script.async = true;
      script.setAttribute("data-b5-maplibre-js", "1");
      script.onload = () => {
        if (window.maplibregl && typeof window.maplibregl.Map === "function") {
          resolve(window.maplibregl);
        } else {
          reject(new Error("MapLibre GL JS 載入後未暴露全域物件"));
        }
      };
      script.onerror = () => reject(new Error("MapLibre GL JS CDN 無法連線"));
      document.head.appendChild(script);
    });
    return state.libPromise;
  }

  function renderFallbackList(container, reason) {
    if (!container) return;
    const rows = state.ports.filter(p => !p.is_watchlist).map(p => {
      const colorCls = p.severity === "critical"
        ? "bg-rose-600 text-white"
        : (p.severity === "watch" ? "bg-amber-500 text-white" : (p.severity === "stale" ? "bg-slate-400 text-white" : "bg-emerald-600 text-white"));
      return `
        <div class="p-2.5 rounded-lg border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <span class="px-1.5 py-0.5 rounded font-bold text-[10px] mr-1.5 ${colorCls}">${safeEsc(p.port_id)}</span>
            <span class="font-bold text-slate-900">${safeEsc(p.name)}</span>
            <span class="text-slate-500 ml-1">${safeEsc(p.country)}</span>
            <div class="text-[11px] text-slate-600 mt-0.5">${safeEsc(p.alert_banner || p.notes)}</div>
          </div>
          <button type="button" data-fallback-pid="${safeEsc(p.port_id)}" class="px-2.5 py-1 rounded bg-slate-900 text-white font-bold text-[11px] shrink-0">詳情</button>
        </div>
      `;
    }).join("");
    container.innerHTML = `
      <div class="h-full overflow-y-auto p-3 bg-slate-50 space-y-2">
        <div class="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-xs font-semibold">
          ⚠️ 向量地圖暫時無法載入（${safeEsc(reason || "離線或 CDN 失敗")}），已自動切換為靜態點位清單退路。
        </div>
        ${rows || `<div class="text-xs text-slate-500 p-4 text-center">尚無港口資料</div>`}
      </div>
    `;
    container.querySelectorAll("[data-fallback-pid]").forEach(btn => {
      btn.addEventListener("click", () => {
        const pid = btn.getAttribute("data-fallback-pid");
        const p = state.ports.find(x => x.port_id === pid);
        if (p) openDetailDrawer(p);
      });
    });
  }

  function buildGeoJson() {
    const features = [];

    if (state.layers.ports) {
      state.ports.forEach(p => {
        if (p.is_watchlist && !state.layers.watchlist) return;
        features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: [p.lng, p.lat] },
          properties: {
            uid: `port:${p.port_id}`,
            kind: "port",
            id: p.port_id,
            name: p.name,
            subtitle: `${p.country}｜${p.port_id}`,
            severity: p.severity,
            is_watchlist: p.is_watchlist ? 1 : 0,
            banner: p.alert_banner || "",
            stroke_color: getStrokeColorForItem(p),
            barrier_level: p.barrierLevel || "neutral"
          }
        });
      });
    }

    state.customers.forEach(c => {
      if (!c.hasCoords) return;
      if (c.is_dormant && !state.layers.dormantCustomers) return;
      if (!c.is_dormant && !state.layers.activeCustomers) return;
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [c.lng, c.lat] },
        properties: {
          uid: `customer:${c.id}`,
          kind: "customer",
          id: c.id,
          name: c.name,
          subtitle: `${c.country}｜${c.status}`,
          is_dormant: c.is_dormant ? 1 : 0,
          stroke_color: getStrokeColorForItem(c),
          ring_radius: getCustomerRingRadius(c.recent4qMt),
          recent4q_mt: c.recent4qMt != null ? c.recent4qMt : -1,
          uncontacted_days: c.uncontactedDays != null ? c.uncontactedDays : -1,
          barrier_level: c.barrierLevel || "neutral"
        }
      });
    });

    if (state.layers.mills) {
      state.mills.forEach(m => {
        if (!m.hasCoords) return;
        features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: [m.lng, m.lat] },
          properties: {
            uid: `mill:${m.id}`,
            kind: "mill",
            id: m.id,
            name: m.name,
            subtitle: `${m.country}｜${m.process || "鋼廠"}`
          }
        });
      });
    }

    return { type: "FeatureCollection", features };
  }

  function findItemByUid(uid) {
    if (!uid) return null;
    if (state.itemIndex.has(uid)) return state.itemIndex.get(uid);
    if (uid.startsWith("port:")) {
      const id = uid.slice(5);
      return state.ports.find(p => p.port_id === id) || null;
    }
    if (uid.startsWith("customer:")) {
      const id = uid.slice(9);
      return state.customers.find(c => c.id === id) || null;
    }
    if (uid.startsWith("mill:")) {
      const id = uid.slice(5);
      return state.mills.find(m => m.id === id) || null;
    }
    return null;
  }

  function createTriangleImage(map) {
    if (map.hasImage("b5-mill-triangle")) return;
    const size = 28;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.beginPath();
    ctx.moveTo(size / 2, 3);
    ctx.lineTo(size - 3, size - 4);
    ctx.lineTo(3, size - 4);
    ctx.closePath();
    ctx.fillStyle = "#9a5b32";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#f8fafc";
    ctx.stroke();
    const imgData = ctx.getImageData(0, 0, size, size);
    map.addImage("b5-mill-triangle", imgData);
  }

  function createSquareImage(map, name, fill, stroke) {
    if (map.hasImage(name)) return;
    const size = 24;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = fill;
    ctx.fillRect(4, 4, size - 8, size - 8);
    ctx.lineWidth = 3;
    ctx.strokeStyle = stroke;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    map.addImage(name, ctx.getImageData(0, 0, size, size));
  }

  function attachCustomLayers(map) {
    if (!map) return;

    try {
      if (typeof map.setProjection === "function") {
        map.setProjection({ type: state.projection === "globe" ? "globe" : "mercator" });
      }
    } catch (_) {}

    createTriangleImage(map);
    createSquareImage(map, "b5-cust-active", "#1e3a8a", "#93c5fd");
    createSquareImage(map, "b5-cust-dormant", "#94a3b8", "#e2e8f0");

    // OpenRailwayMap raster overlay (default OFF)
    if (!map.getSource("b5-railway-src")) {
      map.addSource("b5-railway-src", {
        type: "raster",
        tiles: [
          "https://a.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png",
          "https://b.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png",
          "https://c.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png"
        ],
        tileSize: 256,
        attribution: "© OpenRailwayMap / OpenStreetMap"
      });
    }
    if (!map.getLayer("b5-railway-layer")) {
      map.addLayer({
        id: "b5-railway-layer",
        type: "raster",
        source: "b5-railway-src",
        layout: { visibility: state.layers.rail ? "visible" : "none" },
        paint: { "raster-opacity": 0.65 }
      });
    } else {
      map.setLayoutProperty("b5-railway-layer", "visibility", state.layers.rail ? "visible" : "none");
    }

    const data = buildGeoJson();
    if (!map.getSource("b5-points")) {
      map.addSource("b5-points", {
        type: "geojson",
        data,
        cluster: true,
        clusterMaxZoom: 6,
        clusterRadius: 42
      });
    } else {
      map.getSource("b5-points").setData(data);
    }

    if (!map.getLayer("b5-clusters")) {
      map.addLayer({
        id: "b5-clusters",
        type: "circle",
        source: "b5-points",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": ["step", ["get", "point_count"], "#0f3d68", 8, "#1e3a8a", 20, "#0f172a"],
          "circle-radius": ["step", ["get", "point_count"], 16, 8, 20, 20, 24],
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#ffffff"
        }
      });
    }
    if (!map.getLayer("b5-cluster-count")) {
      map.addLayer({
        id: "b5-cluster-count",
        type: "symbol",
        source: "b5-points",
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-size": 12,
          "text-font": ["Noto Sans Regular"]
        },
        paint: { "text-color": "#ffffff" }
      });
    }

    // Kaohsiung (TWKHH) great-circle radial arcs layer (default OFF)
    const arcsData = buildArcsGeoJson();
    if (!map.getSource("b5-kaohsiung-arcs-src")) {
      map.addSource("b5-kaohsiung-arcs-src", { type: "geojson", data: arcsData });
    } else {
      map.getSource("b5-kaohsiung-arcs-src").setData(arcsData);
    }
    if (!map.getLayer("b5-kaohsiung-arcs")) {
      map.addLayer({
        id: "b5-kaohsiung-arcs",
        type: "line",
        source: "b5-kaohsiung-arcs-src",
        layout: {
          visibility: state.layers.arcs ? "visible" : "none",
          "line-cap": "round",
          "line-join": "round"
        },
        paint: {
          "line-color": ["case", ["==", ["get", "kind"], "customer"], "#0284c7", "#f59e0b"],
          "line-width": ["case", ["==", ["get", "kind"], "customer"], 2.1, 1.7],
          "line-opacity": 0.72,
          "line-dasharray": [2.2, 1.6]
        }
      });
    } else {
      map.setLayoutProperty("b5-kaohsiung-arcs", "visibility", state.layers.arcs ? "visible" : "none");
    }

    // Ports circle layer (outer stroke encoded by barrier lamp / uncontacted mode)
    if (!map.getLayer("b5-ports")) {
      map.addLayer({
        id: "b5-ports",
        type: "circle",
        source: "b5-points",
        filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "kind"], "port"]],
        paint: {
          "circle-color": [
            "match", ["get", "severity"],
            "critical", "#dc2626",
            "watch", "#d97706",
            "stale", "#64748b",
            "#059669"
          ],
          "circle-radius": ["case", ["==", ["get", "severity"], "critical"], 8.5, 6.5],
          "circle-stroke-width": 2.6,
          "circle-stroke-color": ["coalesce", ["get", "stroke_color"], "#ffffff"]
        }
      });
    }

    // Customer data-encoded outer ring (radius = 4Q tonnage, stroke = barrier/uncontacted mode)
    if (!map.getLayer("b5-customer-rings")) {
      map.addLayer({
        id: "b5-customer-rings",
        type: "circle",
        source: "b5-points",
        filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "kind"], "customer"]],
        paint: {
          "circle-color": "rgba(255,255,255,0.22)",
          "circle-radius": ["coalesce", ["get", "ring_radius"], 9],
          "circle-stroke-width": 2.6,
          "circle-stroke-color": ["coalesce", ["get", "stroke_color"], "#64748b"]
        }
      });
    }

    // Customers square symbol layer
    if (!map.getLayer("b5-customers")) {
      map.addLayer({
        id: "b5-customers",
        type: "symbol",
        source: "b5-points",
        filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "kind"], "customer"]],
        layout: {
          "icon-image": ["case", ["==", ["get", "is_dormant"], 1], "b5-cust-dormant", "b5-cust-active"],
          "icon-size": ["case", ["==", ["get", "is_dormant"], 1], 0.8, 0.95],
          "icon-allow-overlap": true
        }
      });
    }

    // Mills triangle symbol layer
    if (!map.getLayer("b5-mills")) {
      map.addLayer({
        id: "b5-mills",
        type: "symbol",
        source: "b5-points",
        filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "kind"], "mill"]],
        layout: {
          "icon-image": "b5-mill-triangle",
          "icon-size": 0.82,
          "icon-allow-overlap": true
        }
      });
    }

    // Subtle labels at higher zoom for ports
    if (!map.getLayer("b5-port-labels")) {
      map.addLayer({
        id: "b5-port-labels",
        type: "symbol",
        source: "b5-points",
        minzoom: 3.2,
        filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "kind"], "port"]],
        layout: {
          "text-field": ["get", "id"],
          "text-size": 10.5,
          "text-offset": [0, 1.35],
          "text-anchor": "top",
          "text-font": ["Noto Sans Regular"],
          "text-optional": true
        },
        paint: {
          "text-color": state.activeStyle === "radar" ? "#e2e8f0" : "#0f172a",
          "text-halo-color": state.activeStyle === "radar" ? "#0f172a" : "#ffffff",
          "text-halo-width": 1.4
        }
      });
    }

    updateLayerSummaryBadge();
  }

  function getVisibleItemsInBounds(requireBounds) {
    const map = state.map;
    let bounds = null;
    if (map && typeof map.getBounds === "function") {
      try { bounds = map.getBounds(); } catch (_) { bounds = null; }
    }
    const inBounds = (item) => {
      if (!item || item.lat == null || item.lng == null) return false;
      if (!bounds) return !requireBounds;
      try { return bounds.contains([item.lng, item.lat]); } catch (_) { return true; }
    };
    const out = [];
    if (state.layers.ports) {
      state.ports.forEach(p => {
        if (p.is_watchlist && !state.layers.watchlist) return;
        if (inBounds(p)) out.push(p);
      });
    }
    state.customers.forEach(c => {
      if (!c.hasCoords) return;
      if (c.is_dormant && !state.layers.dormantCustomers) return;
      if (!c.is_dormant && !state.layers.activeCustomers) return;
      if (inBounds(c)) out.push(c);
    });
    return out;
  }

  function buildArcsGeoJson() {
    if (!state.layers.arcs) return { type: "FeatureCollection", features: [] };
    const targets = getVisibleItemsInBounds(false).filter(it => {
      if (it.port_id === "TWKHH") return false;
      return haversineKm(KAOHSIUNG_COORDS[0], KAOHSIUNG_COORDS[1], it.lng, it.lat) >= 20;
    });
    const features = [];
    targets.forEach(it => {
      const distKm = Math.round(haversineKm(KAOHSIUNG_COORDS[0], KAOHSIUNG_COORDS[1], it.lng, it.lat));
      const lines = buildGreatCircleArcLines(KAOHSIUNG_COORDS, [it.lng, it.lat], 48);
      const freightText = lookupLocalPrivateFreightText(it);
      features.push({
        type: "Feature",
        geometry: lines.length === 1
          ? { type: "LineString", coordinates: lines[0] }
          : { type: "MultiLineString", coordinates: lines },
        properties: {
          uid: getItemUid(it) || "",
          kind: it.kind,
          target_name: it.name || it.port_id || "",
          dist_km: distKm,
          freight_text: freightText
        }
      });
    });
    return { type: "FeatureCollection", features };
  }

  function refreshArcsLayer() {
    const map = state.map;
    if (!map) return;
    const src = map.getSource("b5-kaohsiung-arcs-src");
    if (src && typeof src.setData === "function") {
      src.setData(buildArcsGeoJson());
    }
    if (map.getLayer("b5-kaohsiung-arcs")) {
      map.setLayoutProperty("b5-kaohsiung-arcs", "visibility", state.layers.arcs ? "visible" : "none");
    }
  }

  function renderLeftRadarPanel() {
    const statsBar = document.getElementById("b5ViewportStatsBar");
    const listEl = document.getElementById("b5SidebarList");
    const legendEl = document.getElementById("b5EncodingLegendInline");
    if (legendEl) {
      legendEl.textContent = state.colorMode === "uncontacted"
        ? "未聯絡天數（>60紅／30–60黃／<30綠）"
        : "貿易壁壘紅黃綠燈（公開基準）";
    }
    if (!statsBar || !listEl) return;

    const items = getVisibleItemsInBounds(false);
    const custCount = items.filter(x => x.kind === "customer").length;
    const portCount = items.filter(x => x.kind === "port").length;
    const tonValues = items.map(x => x.recent4qMt).filter(v => v != null && Number.isFinite(v) && v > 0);
    const totalTon = tonValues.length ? tonValues.reduce((a, b) => a + b, 0) : null;
    const riskCount = items.filter(x =>
      (x.kind === "port" && x.severity === "critical")
      || x.barrierLevel === "red"
      || (x.uncontactedDays != null && x.uncontactedDays > 60)
    ).length;

    statsBar.innerHTML = `
      <div class="bg-white rounded-lg border border-slate-200 px-1.5 py-1 min-w-0">
        <div class="text-[9.5px] text-slate-500">視野點位</div>
        <div class="text-[11px] font-black text-slate-900 font-mono truncate">${custCount}客/${portCount}港</div>
      </div>
      <div class="bg-white rounded-lg border border-slate-200 px-1.5 py-1 min-w-0">
        <div class="text-[9.5px] text-slate-500">近四季接單</div>
        <div class="text-[11px] font-black text-blue-900 font-mono truncate">${totalTon !== null ? `${Math.round(totalTon).toLocaleString()} MT` : "—"}</div>
      </div>
      <div class="bg-white rounded-lg border border-slate-200 px-1.5 py-1 min-w-0">
        <div class="text-[9.5px] text-slate-500">高風險/警示</div>
        <div class="text-[11px] font-black ${riskCount > 0 ? "text-rose-700" : "text-emerald-700"} font-mono truncate">${riskCount}</div>
      </div>
    `;

    const sorted = items.slice().sort((a, b) => {
      if (state.sortMode === "tonnage") {
        const av = a.recent4qMt != null ? a.recent4qMt : -1;
        const bv = b.recent4qMt != null ? b.recent4qMt : -1;
        if (bv !== av) return bv - av;
      } else if (state.sortMode === "uncontacted") {
        const av = a.uncontactedDays != null ? a.uncontactedDays : -1;
        const bv = b.uncontactedDays != null ? b.uncontactedDays : -1;
        if (bv !== av) return bv - av;
      }
      const na = `${a.country || ""} ${a.name || ""}`;
      const nb = `${b.country || ""} ${b.name || ""}`;
      return na.localeCompare(nb, "zh-Hant");
    });

    if (!sorted.length) {
      listEl.innerHTML = `<div class="p-4 text-center text-[11px] text-slate-500">目前視野內無開啟圖層的點位。</div>`;
      return;
    }

    listEl.innerHTML = sorted.slice(0, 120).map(it => {
      const uid = getItemUid(it) || "";
      const isSelected = state.selectedFeature && getItemUid(state.selectedFeature) === uid;
      const strokeHex = getStrokeColorForItem(it);
      const blMeta = getBarrierLabel(it.barrierLevel);
      const icon = it.kind === "port" ? "⚓" : "🏢";
      const tonTxt = it.recent4qMt != null ? `${Math.round(it.recent4qMt).toLocaleString()} MT` : "—";
      const daysTxt = it.uncontactedDays != null ? `${it.uncontactedDays} 天` : "—";
      return `
        <button type="button" data-b5-list-uid="${safeEsc(uid)}" class="w-full text-left px-2.5 py-2 hover:bg-blue-50 transition flex items-start gap-2 ${isSelected ? "bg-amber-50/80" : "bg-white"}">
          <span class="w-2.5 h-2.5 rounded-full mt-1 shrink-0" style="background:${strokeHex};box-shadow:0 0 0 1.5px #fff,0 0 0 2.5px ${strokeHex}55;"></span>
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-center justify-between gap-1">
              <span class="font-bold text-slate-900 truncate text-[11.5px]">${icon} ${safeEsc(it.name)}</span>
              <span class="text-[9.5px] px-1.5 py-0.2 rounded border shrink-0 ${blMeta.cls}">${blMeta.txt}</span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500">
              <span class="truncate">${safeEsc(it.country || it.region || "")}${it.port_id ? ` · ${safeEsc(it.port_id)}` : ""}</span>
              <span class="font-mono shrink-0">單:${tonTxt} · 未聯:${daysTxt}</span>
            </div>
          </div>
        </button>`;
    }).join("");

    listEl.querySelectorAll("[data-b5-list-uid]").forEach(btn => {
      btn.addEventListener("click", () => {
        const target = findItemByUid(btn.getAttribute("data-b5-list-uid"));
        if (target) focusAndOpenItem(target);
      });
    });
  }

  function syncLeftPanelUI() {
    if (state.leftPanelCollapsed === null) {
      state.leftPanelCollapsed = Boolean(state.isMobile());
    }
    const panel = document.getElementById("b5LeftRadarPanel");
    const body = document.getElementById("b5LeftPanelBody");
    const collapseBtn = document.getElementById("b5LeftPanelCollapseBtn");
    const expandBtn = document.getElementById("b5LeftPanelExpandBtn");
    if (!panel || !body) return;
    if (state.isMobile()) {
      panel.classList.remove("hidden");
      body.classList.toggle("hidden", state.leftPanelCollapsed);
      if (collapseBtn) collapseBtn.textContent = state.leftPanelCollapsed ? "展開" : "收合";
      if (expandBtn) expandBtn.classList.add("hidden");
    } else {
      panel.classList.toggle("hidden", state.leftPanelCollapsed);
      body.classList.remove("hidden");
      if (collapseBtn) collapseBtn.textContent = "收合";
      if (expandBtn) expandBtn.classList.toggle("hidden", !state.leftPanelCollapsed);
    }
    if (state.map) setTimeout(() => { try { state.map.resize(); } catch (_) {} }, 60);
  }

  function syncEncodingAndArcButtons() {
    const arcsBtn = document.getElementById("b5ArcsToggleBtn");
    if (arcsBtn) {
      const on = Boolean(state.layers.arcs);
      arcsBtn.className = on
        ? "whitespace-nowrap shrink-0 px-2 py-1 rounded-full text-[11px] font-extrabold bg-amber-500 text-slate-950 border border-amber-600 shadow-sm"
        : "whitespace-nowrap shrink-0 px-2 py-1 rounded-full text-[11px] font-semibold bg-white/90 text-slate-600 border border-slate-300 hover:bg-slate-100";
    }
    document.querySelectorAll("[data-b5-color-mode]").forEach(btn => {
      const active = btn.getAttribute("data-b5-color-mode") === state.colorMode;
      btn.className = active
        ? "whitespace-nowrap shrink-0 px-2 py-1 rounded-full text-[10.5px] font-bold bg-emerald-700 text-white border border-emerald-700"
        : "whitespace-nowrap shrink-0 px-2 py-1 rounded-full text-[10.5px] font-semibold bg-white/90 text-slate-600 border border-slate-300 hover:bg-slate-100";
    });
    document.querySelectorAll("[data-b5-sort]").forEach(btn => {
      const active = btn.getAttribute("data-b5-sort") === state.sortMode;
      btn.className = active
        ? "whitespace-nowrap shrink-0 px-2 py-1 rounded-full text-[10.5px] font-bold bg-blue-900 text-white border border-blue-900"
        : "whitespace-nowrap shrink-0 px-2 py-1 rounded-full text-[10.5px] font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-100";
    });
  }

  function refreshGeoJsonData() {
    syncDbEntities();
    if (state.map) {
      const src = state.map.getSource("b5-points");
      if (src && typeof src.setData === "function") {
        src.setData(buildGeoJson());
      }
      if (state.map.getLayer("b5-railway-layer")) {
        state.map.setLayoutProperty("b5-railway-layer", "visibility", state.layers.rail ? "visible" : "none");
      }
      refreshArcsLayer();
    }
    updateLayerSummaryBadge();
    renderLeftRadarPanel();
  }

  function updateLayerSummaryBadge() {
    const badge = document.getElementById("b5LayerSummaryBadge");
    if (!badge) return;
    const portCount = state.ports.filter(p => !p.is_watchlist).length;
    const critCount = state.ports.filter(p => !p.is_watchlist && p.severity === "critical").length;
    const actCust = state.customers.filter(c => !c.is_dormant).length;
    badge.textContent = `港口 ${portCount}（紅警 ${critCount}）｜進行中客戶 ${actCust}｜鋼廠 ${state.mills.length}${state.layers.rail ? "｜鐵路網開" : ""}`;
  }

  function hideOverlapPicker() {
    if (state.pickerEl) {
      state.pickerEl.remove();
      state.pickerEl = null;
    }
  }

  function showOverlapPicker(items, point) {
    hideOverlapPicker();
    const wrap = document.getElementById("b5VectorMapShell");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "absolute z-[520] bg-white border border-slate-300 rounded-xl shadow-2xl p-1.5 min-w-[200px] max-w-[260px] max-h-[220px] overflow-y-auto text-xs space-y-1";
    el.style.left = `${Math.max(12, Math.min(wrap.clientWidth - 230, point.x + 10))}px`;
    el.style.top = `${Math.max(60, Math.min(wrap.clientHeight - 230, point.y + 10))}px`;
    el.innerHTML = `<div class="px-2 py-0.5 text-[10px] font-bold text-slate-500">重合點位（請挑選）</div>` + items.map(it => {
      const icon = it.kind === "port" ? "⚓" : (it.kind === "customer" ? "🏢" : "🏭");
      return `<button type="button" data-pick-uid="${safeEsc(it.kind + ":" + (it.kind === "port" ? it.port_id : it.id))}" class="w-full text-left px-2 py-1.5 rounded-lg hover:bg-blue-50 flex items-center gap-1.5">
        <span>${icon}</span><span class="font-bold text-slate-900 truncate">${safeEsc(it.name)}</span>
      </button>`;
    }).join("");
    el.querySelectorAll("[data-pick-uid]").forEach(btn => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const found = findItemByUid(btn.getAttribute("data-pick-uid"));
        hideOverlapPicker();
        if (found) focusAndOpenItem(found);
      });
    });
    wrap.appendChild(el);
    state.pickerEl = el;
  }

  function renderPortTagCapsules(port) {
    const tags = Array.isArray(port.tags) ? port.tags.slice(0, 4) : [];
    if (!tags.length) return "";
    return `<div class="flex flex-wrap gap-1.5 mt-1.5">${tags.map(t => {
      const meta = CATEGORY_META[t] || { label: t, solid: "#475569", bg: "#f1f5f9", text: "#334155", border: "#cbd5e1" };
      const isHot = (port.active_alert_cats || []).includes(t) ||
        (port.severity === "critical" && (t === "climate" || t === "congestion" || t === "war" || t === "regulatory"));
      if (isHot) {
        return `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold text-white shadow-sm" style="background:${meta.solid}">${safeEsc(meta.label)}</span>`;
      }
      return `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold border opacity-75" style="background:${meta.bg};color:${meta.text};border-color:${meta.border}">${safeEsc(meta.label)}</span>`;
    }).join("")}</div>`;
  }

  function buildReturnSnapshot() {
    if (!state.map) return null;
    const c = state.map.getCenter();
    return {
      center: [c.lng, c.lat],
      zoom: state.map.getZoom(),
      style: state.activeStyle,
      projection: state.projection,
      layers: Object.assign({}, state.layers),
      item: state.selectedFeature
    };
  }

  function showReturnToMapBanner(label) {
    let bar = document.getElementById("b5ReturnFloatingBar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "b5ReturnFloatingBar";
      bar.className = "fixed top-16 left-4 z-[900] flex items-center gap-2";
      document.body.appendChild(bar);
    }
    bar.innerHTML = `<button type="button" onclick="window.b5ReturnToMap()" class="px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-xl border border-slate-700 flex items-center gap-1.5">← 回地圖${label ? `（${safeEsc(label)}）` : ""}</button>`;
    bar.classList.remove("hidden");
  }

  function hideReturnToMapBanner() {
    const bar = document.getElementById("b5ReturnFloatingBar");
    if (bar) bar.classList.add("hidden");
  }

  function jumpWithReturn(targetView, label, postFn) {
    state.returnState = buildReturnSnapshot();
    if (typeof window.switchView === "function") window.switchView(targetView);
    if (typeof postFn === "function") setTimeout(postFn, 120);
    showReturnToMapBanner(label);
  }

  // ==================== 4-Layer Focus Glow & Sticky Label ====================
  let b5FocusMarker = null;
  let b5FocusUid = null;
  let b5FocusSeq = 0;

  function ensureB5FocusStyles() {
    if (document.querySelector('style[data-b5-focus-css="1"]')) return;
    const style = document.createElement("style");
    style.setAttribute("data-b5-focus-css", "1");
    style.textContent = `
      @keyframes b5FocusPulse {
        0%   { transform: translate(-50%, -50%) scale(0.75); opacity: 0.92; }
        70%  { transform: translate(-50%, -50%) scale(2.05); opacity: 0; }
        100% { transform: translate(-50%, -50%) scale(2.05); opacity: 0; }
      }
      .b5-focus-marker {
        position: relative;
        width: 28px;
        height: 28px;
        pointer-events: none;
        z-index: 450;
      }
      .b5-focus-ring {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 30px;
        height: 30px;
        border-radius: 9999px;
        border: 3px solid #f59e0b;
        background: rgba(245, 158, 11, 0.22);
        transform: translate(-50%, -50%);
        animation: b5FocusPulse 1.6s ease-out infinite;
        pointer-events: none;
      }
      .b5-focus-ring--cluster {
        width: 44px;
        height: 44px;
        border-width: 3.5px;
      }
      .b5-focus-core {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 14px;
        height: 14px;
        border-radius: 4px;
        background: #f59e0b;
        border: 2.5px solid #ffffff;
        box-shadow: 0 0 0 2px #0f172a, 0 2px 10px rgba(245, 158, 11, 0.75);
        transform: translate(-50%, -50%);
        pointer-events: none;
      }
      .b5-focus-core--cluster {
        opacity: 0;
      }
      .b5-focus-label {
        position: absolute;
        left: 50%;
        bottom: calc(100% + 4px);
        transform: translateX(-50%);
        background: #ffffff;
        color: #0f172a;
        border: 1.5px solid #0f172a;
        border-radius: 9999px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 800;
        line-height: 1.25;
        white-space: nowrap;
        max-width: 180px;
        overflow: hidden;
        text-overflow: ellipsis;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.28);
        pointer-events: none;
      }
      .b5-focus-label--cluster {
        border-color: #d97706;
        background: #fffbeb;
        color: #78350f;
        bottom: calc(100% + 10px);
      }
      @media (prefers-reduced-motion: reduce) {
        .b5-focus-ring {
          animation: none;
          opacity: 0.95;
          box-shadow: 0 0 0 5px rgba(245, 158, 11, 0.34), 0 0 0 9px rgba(245, 158, 11, 0.16);
        }
      }
    `;
    document.head.appendChild(style);
  }

  function getItemUid(item) {
    if (!item) return null;
    if (item.kind === "port") return `port:${item.port_id}`;
    if (item.kind === "customer") return `customer:${item.id}`;
    if (item.kind === "mill") return `mill:${item.id}`;
    return null;
  }

  function getFocusShortLabel(item) {
    if (!item) return "";
    const raw = String(item.short_name || item.name || item.port_id || "").trim();
    return raw.length > 20 ? `${raw.slice(0, 19)}…` : raw;
  }

  function applyFocusDimming(selectedUid) {
    const map = state.map;
    if (!map) return;
    try {
      if (map.getLayer("b5-customers")) {
        map.setPaintProperty(
          "b5-customers",
          "icon-opacity",
          selectedUid ? ["case", ["==", ["get", "uid"], selectedUid], 1, 0.35] : 1
        );
      }
    } catch (_) {}
  }

  function clearFocusHighlight() {
    b5FocusSeq++;
    b5FocusUid = null;
    if (b5FocusMarker) {
      try { b5FocusMarker.remove(); } catch (_) {}
      b5FocusMarker = null;
    }
    applyFocusDimming(null);
  }

  function renderFocusMarkerAt(coords, labelText, isCluster) {
    const map = state.map;
    if (!map || !window.maplibregl || !Array.isArray(coords) || coords.length < 2) return;
    ensureB5FocusStyles();
    if (b5FocusMarker) {
      try { b5FocusMarker.remove(); } catch (_) {}
      b5FocusMarker = null;
    }
    const el = document.createElement("div");
    el.className = "b5-focus-marker";
    el.innerHTML = `
      <span class="b5-focus-ring${isCluster ? " b5-focus-ring--cluster" : ""}"></span>
      <span class="b5-focus-core${isCluster ? " b5-focus-core--cluster" : ""}"></span>
      <span class="b5-focus-label${isCluster ? " b5-focus-label--cluster" : ""}">${safeEsc(labelText)}</span>
    `;
    b5FocusMarker = new window.maplibregl.Marker({ element: el, anchor: "center" })
      .setLngLat(coords)
      .addTo(map);
    const wrap = b5FocusMarker.getElement();
    if (wrap && wrap.style) {
      wrap.style.zIndex = "450";
      wrap.style.pointerEvents = "none";
    }
  }

  async function updateFocusHighlight(item) {
    const map = state.map;
    if (!map || !item || item.hasCoords === false || item.lat == null || item.lng == null) {
      clearFocusHighlight();
      return;
    }
    const uid = getItemUid(item);
    const seq = ++b5FocusSeq;
    b5FocusUid = uid;
    applyFocusDimming(uid);

    const shortLabel = getFocusShortLabel(item);
    const directCoords = [item.lng, item.lat];

    // Check if the item is currently swallowed inside a rendered cluster
    let foundCluster = null;
    try {
      const layerExists = map.getLayer("b5-clusters");
      const src = map.getSource("b5-points");
      if (layerExists && src && typeof src.getClusterLeaves === "function") {
        // First check whether the point itself is already unclustered & visible
        const ownLayer = item.kind === "port" ? "b5-ports" : (item.kind === "mill" ? "b5-mills" : "b5-customers");
        const unclusteredHits = map.getLayer(ownLayer)
          ? map.queryRenderedFeatures({ layers: [ownLayer] }).filter(f => f.properties?.uid === uid)
          : [];
        if (unclusteredHits.length === 0) {
          const clusters = map.queryRenderedFeatures({ layers: ["b5-clusters"] });
          for (let i = 0; i < clusters.length; i++) {
            const c = clusters[i];
            const cid = c?.properties?.cluster_id;
            if (cid == null) continue;
            const leaves = await src.getClusterLeaves(cid, 120, 0);
            if (seq !== b5FocusSeq) return;
            if (Array.isArray(leaves) && leaves.some(lf => lf?.properties?.uid === uid)) {
              foundCluster = c;
              break;
            }
          }
        }
      }
    } catch (_) {}

    if (seq !== b5FocusSeq) return;
    if (foundCluster && Array.isArray(foundCluster.geometry?.coordinates)) {
      renderFocusMarkerAt(foundCluster.geometry.coordinates, `含 ${shortLabel}`, true);
    } else {
      renderFocusMarkerAt(directCoords, shortLabel, false);
    }
  }

  function computeDrawerAwarePadding() {
    const drawer = document.getElementById("b5DetailDrawer");
    const shell = document.getElementById("b5VectorMapShell");
    const shellRect = shell ? shell.getBoundingClientRect() : null;
    if (state.isMobile()) {
      const rectH = drawer ? drawer.getBoundingClientRect().height : 0;
      const bottomPad = Math.max(180, Math.min(340, Math.round(rectH || 240)));
      return { top: 60, bottom: bottomPad, left: 20, right: 20 };
    }
    let drawerW = 370;
    if (drawer) {
      const w = drawer.getBoundingClientRect().width;
      if (w >= 260 && w <= 560) drawerW = w;
    }
    // 桌機版精簡上方浮動列預留並對齊上下 padding，確保目標垂直落在可視地圖中央（約 45%–55% 高度）
    let topBarH = 60;
    if (shell) {
      const topOverlay = shell.querySelector(".absolute.top-2\\.5");
      if (topOverlay) {
        const h = Math.round(topOverlay.getBoundingClientRect().height);
        if (h >= 36 && h <= 140) topBarH = Math.min(96, Math.max(52, h - 16));
      }
    }
    const maxVert = shellRect && shellRect.height > 240 ? Math.floor(shellRect.height * 0.22) : 96;
    const topPad = Math.max(48, Math.min(maxVert, topBarH));
    const bottomPad = topPad;
    return {
      top: Math.max(0, topPad),
      bottom: Math.max(0, bottomPad),
      left: 40,
      right: Math.max(0, Math.round(drawerW + 24))
    };
  }

  function openDetailDrawer(item) {
    if (!item) return;
    state.selectedFeature = item;
    hideOverlapPicker();
    updateFocusHighlight(item);
    const drawer = document.getElementById("b5DetailDrawer");
    const badge = document.getElementById("b5DrawerBadge");
    const title = document.getElementById("b5DrawerTitle");
    const body = document.getElementById("b5DrawerBody");
    if (!drawer || !title || !body) return;

    const gmapsUrl = item.hasCoords !== false && item.lat != null && item.lng != null
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${item.lat},${item.lng}`)}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${item.name || ""} ${item.country || ""}`)}`;
    let html = "";

    if (item.kind === "port") {
      const sevLabel = item.severity === "critical" ? "紅警／管制中" : (item.severity === "watch" ? "黃燈觀察" : (item.severity === "stale" ? "舊資料／待覆核" : "綠燈正常"));
      const sevCls = item.severity === "critical" ? "text-rose-300" : (item.severity === "watch" ? "text-amber-300" : (item.severity === "stale" ? "text-slate-300" : "text-emerald-300"));
      if (badge) badge.innerHTML = `<span class="${sevCls}">⚓ ${safeEsc(item.port_id)}｜${sevLabel}</span>`;
      title.textContent = item.name;

      const bannerBg = item.severity === "critical" ? "bg-rose-600 text-white" : (item.severity === "watch" ? "bg-amber-100 text-amber-950 border border-amber-300" : "bg-slate-100 text-slate-800 border border-slate-200");
      html += `<div class="p-2.5 rounded-xl font-bold text-xs leading-snug ${bannerBg}">${safeEsc(item.alert_banner || "目前無特殊警訊")}${item.banner_source ? `<div class="text-[10px] opacity-85 mt-1 font-normal">來源：${safeEsc(item.banner_source)}</div>` : ""}</div>`;
      html += renderPortTagCapsules(item);

      if (item.bench_stale) {
        html += `<div class="p-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-semibold">⚠️ 靜態基準資料逾 ${BENCH_STALE_DAYS} 天（${safeEsc(item.as_of || "無日期")}），請重新覆核。</div>`;
      }
      if (item.stale_alerts && item.stale_alerts.length > 0) {
        html += `<div class="p-2 rounded-lg bg-slate-100 border border-slate-300 text-slate-700 text-[11px]">ℹ️ 另有 ${item.stale_alerts.length} 筆動態事件逾 ${ALERT_STALE_DAYS} 天，已降級為「舊資料／待覆核」。</div>`;
      }

      html += `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
        <div class="font-bold text-slate-900">港口備註與條件</div>
        <div class="text-slate-700 leading-relaxed">${safeEsc(item.notes || "無補充備註")}</div>
        <div class="text-[11px] text-slate-500 pt-1">區域：${safeEsc(item.region)}｜國家：${safeEsc(item.country)}｜座標：${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}</div>
      </div>`;

      // Private localStorage note box (never written to public JSON)
      const priv = getLocalPrivateHints(item.port_id);
      html += `<div class="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="font-bold text-indigo-950 text-[11px]">🔒 本機私有備註（僅存 localStorage）</span>
          <button type="button" id="b5EditPrivNoteBtn" class="text-[11px] font-bold text-indigo-700 hover:underline">${priv ? "編輯" : "新增"}</button>
        </div>
        <div id="b5PrivNoteDisplay" class="text-[11px] text-slate-700 whitespace-pre-line">${priv ? safeEsc(priv.text || "") : "尚未記錄本機私有客戶／碼頭備註。"}</div>
        <div id="b5PrivNoteEditor" class="hidden space-y-1.5">
          <textarea id="b5PrivNoteInput" rows="3" class="w-full border border-indigo-300 rounded-lg p-2 text-xs bg-white" placeholder="僅存本機瀏覽器，不會寫入公開 repo...">${priv ? safeEsc(priv.text || "") : ""}</textarea>
          <div class="flex justify-end gap-1.5">
            <button type="button" id="b5CancelPrivNoteBtn" class="px-2 py-1 rounded bg-white border border-slate-300 text-[11px]">取消</button>
            <button type="button" id="b5SavePrivNoteBtn" class="px-2.5 py-1 rounded bg-indigo-700 text-white text-[11px] font-bold">儲存本機</button>
          </div>
        </div>
      </div>`;

      // Related mills in same port_id (in-place switch)
      const relMills = state.mills.filter(m => m.port_id && m.port_id === item.port_id);
      if (relMills.length > 0) {
        html += `<div class="space-y-1.5"><div class="text-[11px] font-bold text-slate-500">同區關聯鋼廠（就地換卡）</div><div class="flex flex-wrap gap-1.5">${relMills.map(m =>
          `<button type="button" data-rel-uid="${safeEsc("mill:" + m.id)}" class="px-2 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-900 border border-orange-200 text-[11px] font-semibold">🏭 ${safeEsc(m.name)}</button>`
        ).join("")}</div></div>`;
      }

      // Max 2 primary buttons + 1 secondary link
      html += `<div class="grid grid-cols-2 gap-2 pt-1">
        <button type="button" id="b5ActionCalc" class="px-3 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-extrabold text-xs">去算價</button>
        <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-xs text-center border border-slate-300">Google Maps</a>
      </div>
      <div class="pt-0.5 text-center">
        <button type="button" id="b5ActionBarrier" class="text-xs font-bold text-rose-700 hover:underline">看貿易壁壘 (C-1) →</button>
      </div>`;
    } else if (item.kind === "customer") {
      if (badge) badge.innerHTML = `<span class="text-sky-300">🏢 ${item.is_dormant ? "休眠／結案客戶" : "進行中客戶"}｜${safeEsc(item.country)}</span>`;
      title.textContent = item.name;
      html += `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
        <div><span class="font-bold text-slate-600">狀態：</span>${safeEsc(item.status)}</div>
        ${item.grades ? `<div><span class="font-bold text-slate-600">鋼種：</span>${safeEsc(item.grades)}</div>` : ""}
        ${item.port ? `<div><span class="font-bold text-slate-600">卸貨港：</span>${safeEsc(item.port)}</div>` : ""}
        ${item.note ? `<div class="text-slate-700 pt-1">${safeEsc(item.note)}</div>` : ""}
      </div>
      <div class="grid grid-cols-2 gap-2 pt-1">
        <button type="button" id="b5ActionB1" class="px-3 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-extrabold text-xs">開 B-1 紀錄</button>
        <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-xs text-center border border-slate-300">Google Maps 導航</a>
      </div>
      <div class="pt-0.5 text-center">
        <button type="button" id="b5ActionCopyVisit" class="text-xs font-bold text-indigo-700 hover:underline">📋 複製拜訪摘要</button>
      </div>`;
    } else if (item.kind === "mill") {
      if (badge) badge.innerHTML = `<span class="text-amber-300">🏭 競爭鋼廠｜${safeEsc(item.country)}</span>`;
      title.textContent = item.name;
      html += `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
        ${item.group ? `<div><span class="font-bold text-slate-600">集團：</span>${safeEsc(item.group)}</div>` : ""}
        ${item.process ? `<div><span class="font-bold text-slate-600">製程：</span>${safeEsc(item.process)}</div>` : ""}
        ${item.capacity ? `<div><span class="font-bold text-slate-600">產能：</span>${safeEsc(item.capacity)}</div>` : ""}
        ${item.note ? `<div class="text-slate-700 pt-1">${safeEsc(item.note)}</div>` : ""}
      </div>
      <div class="grid grid-cols-2 gap-2 pt-1">
        <button type="button" id="b5ActionB3" class="px-3 py-2 rounded-xl bg-amber-700 hover:bg-amber-600 text-white font-extrabold text-xs">看 B-3 動態</button>
        <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-xs text-center border border-slate-300">Google Maps</a>
      </div>`;
    }

    body.innerHTML = html;

    // Show drawer (desktop right slide, mobile bottom sheet)
    drawer.classList.remove("hidden", "pointer-events-none", "translate-x-full", "md:translate-x-full", "translate-y-full", "md:translate-y-full");
    drawer.classList.add("pointer-events-auto");
    if (state.isMobile()) {
      drawer.classList.remove("translate-x-0", "md:translate-x-0");
      drawer.classList.add("translate-y-0");
    } else {
      drawer.classList.remove("translate-y-0");
      drawer.classList.add("translate-x-0", "md:translate-x-0");
    }

    // Bind dynamic handlers
    body.querySelectorAll("[data-rel-uid]").forEach(btn => {
      btn.addEventListener("click", () => {
        const target = findItemByUid(btn.getAttribute("data-rel-uid"));
        if (target) focusAndOpenItem(target);
      });
    });

    const editPrivBtn = body.querySelector("#b5EditPrivNoteBtn");
    const privDisplay = body.querySelector("#b5PrivNoteDisplay");
    const privEditor = body.querySelector("#b5PrivNoteEditor");
    if (editPrivBtn && privEditor && privDisplay) {
      editPrivBtn.addEventListener("click", () => {
        privEditor.classList.remove("hidden");
        privDisplay.classList.add("hidden");
      });
      body.querySelector("#b5CancelPrivNoteBtn")?.addEventListener("click", () => {
        privEditor.classList.add("hidden");
        privDisplay.classList.remove("hidden");
      });
      body.querySelector("#b5SavePrivNoteBtn")?.addEventListener("click", () => {
        const txt = body.querySelector("#b5PrivNoteInput")?.value || "";
        savePrivatePortNote(item.port_id, { text: txt, updated_at: new Date().toISOString().slice(0, 10) });
        privDisplay.textContent = txt || "尚未記錄本機私有客戶／碼頭備註。";
        privEditor.classList.add("hidden");
        privDisplay.classList.remove("hidden");
      });
    }

    body.querySelector("#b5ActionCalc")?.addEventListener("click", () => {
      const targetView = /歐|英/.test(item.region || "") ? "calc-eu" : "calc";
      jumpWithReturn(targetView, item.port_id);
    });
    body.querySelector("#b5ActionBarrier")?.addEventListener("click", () => {
      jumpWithReturn("policy", item.port_id);
    });
    body.querySelector("#b5ActionB1")?.addEventListener("click", () => {
      jumpWithReturn("customers", item.name, () => {
        if (typeof window.openB1CustomerDrawer === "function" && typeof item.b1Index === "number") {
          window.openB1CustomerDrawer(item.b1Index);
        }
      });
    });
    body.querySelector("#b5ActionB3")?.addEventListener("click", () => {
      jumpWithReturn("market", item.name);
    });
    body.querySelector("#b5ActionCopyVisit")?.addEventListener("click", () => {
      const summary = `[P15 客戶摘要] ${item.name}（${item.country}）｜狀態：${item.status}${item.grades ? `｜鋼種：${item.grades}` : ""}${item.port ? `｜卸貨港：${item.port}` : ""}`;
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(summary).catch(() => {});
      const btn = body.querySelector("#b5ActionCopyVisit");
      if (btn) btn.textContent = "✅ 已複製拜訪摘要";
    });
  }

  function closeDetailDrawer() {
    state.selectedFeature = null;
    clearFocusHighlight();
    hideOverlapPicker();
    const drawer = document.getElementById("b5DetailDrawer");
    if (!drawer) return;
    drawer.classList.remove("translate-x-0", "md:translate-x-0", "translate-y-0", "pointer-events-auto");
    drawer.classList.add("pointer-events-none", "translate-y-full", "md:translate-y-0", "md:translate-x-full");
  }

  function focusAndOpenItem(item) {
    if (!item) return;
    if (item.kind === "port") {
      state.layers.ports = true;
      if (item.is_watchlist) state.layers.watchlist = true;
    } else if (item.kind === "customer") {
      if (item.is_dormant) state.layers.dormantCustomers = true;
      else state.layers.activeCustomers = true;
    } else if (item.kind === "mill") {
      state.layers.mills = true;
    }
    syncLayerToggleButtons();
    refreshGeoJsonData();

    if (state.map && item.hasCoords !== false && item.lat != null && item.lng != null) {
      const shell = document.getElementById("b5VectorMapShell");
      if (shell && typeof shell.scrollIntoView === "function") {
        const sr = shell.getBoundingClientRect();
        const vh = window.innerHeight || document.documentElement.clientHeight || 0;
        if (sr.top < 12 || sr.bottom > vh - 12) {
          shell.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
      const padding = computeDrawerAwarePadding();
      // clusterMaxZoom 為 6；優先放大至 7.2 以上自動拆開一般聚合圈
      const targetZoom = item.kind === "customer"
        ? Math.max(state.map.getZoom(), 7.2)
        : Math.max(state.map.getZoom(), 5.5);
      state.map.easeTo({
        center: [item.lng, item.lat],
        zoom: targetZoom,
        padding,
        duration: 650
      });
    }
    openDetailDrawer(item);
  }

  function syncLayerToggleButtons() {
    document.querySelectorAll("[data-b5-layer]").forEach(btn => {
      const key = btn.getAttribute("data-b5-layer");
      const on = Boolean(state.layers[key]);
      btn.className = on
        ? "px-2 py-1 rounded-full text-[11px] font-bold bg-blue-900 text-white border border-blue-900 shadow-sm"
        : "px-2 py-1 rounded-full text-[11px] font-semibold bg-white/90 text-slate-600 border border-slate-300 hover:bg-slate-100";
    });
  }

  function syncStyleAndProjButtons() {
    document.querySelectorAll("[data-b5-style]").forEach(btn => {
      const id = btn.getAttribute("data-b5-style");
      btn.className = id === state.activeStyle
        ? "px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-slate-900 text-white"
        : "px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white/90 text-slate-700 hover:bg-slate-100";
    });
    const globeBtn = document.getElementById("b5GlobeToggleBtn");
    if (globeBtn) {
      const isGlobe = state.projection === "globe";
      globeBtn.className = isGlobe
        ? "px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-indigo-700 text-white border border-indigo-800"
        : "px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/90 text-slate-700 border border-slate-300 hover:bg-slate-100";
      globeBtn.textContent = isGlobe ? "🌐 地球儀" : "🗺 平面";
    }
  }

  function setBasemapStyle(styleId) {
    const cfg = BASEMAP_STYLES[styleId] || BASEMAP_STYLES.sea;
    state.activeStyle = cfg.id;
    syncStyleAndProjButtons();
    if (!state.map) return;
    // Safeguard: MapLibre v5 setStyle resets projection and custom layers;
    // re-apply projection & re-attach all layers on style.load.
    state.map.once("style.load", () => {
      attachCustomLayers(state.map);
    });
    state.map.setStyle(cfg.url);
  }

  function toggleProjection() {
    state.projection = state.projection === "globe" ? "mercator" : "globe";
    syncStyleAndProjButtons();
    if (state.map && typeof state.map.setProjection === "function") {
      try {
        state.map.setProjection({ type: state.projection === "globe" ? "globe" : "mercator" });
      } catch (_) {}
    }
  }

  function focusRegion(code) {
    const v = REGION_VIEWS[code] || REGION_VIEWS.ALL;
    state.region = REGION_VIEWS[code] ? code : "ALL";
    document.querySelectorAll("[data-b5-region]").forEach(btn => {
      const active = btn.getAttribute("data-b5-region") === state.region;
      btn.className = active
        ? "px-2 py-1 rounded-lg text-[11px] font-extrabold bg-slate-900 text-white"
        : "px-2 py-1 rounded-lg text-[11px] font-semibold bg-white/90 text-slate-700 border border-slate-300 hover:bg-slate-100";
    });
    if (state.map) {
      state.map.flyTo({ center: v.center, zoom: v.zoom, duration: 700 });
    }
  }

  function normalizeCustomerBaseKey(str) {
    return String(str || "")
      .split(/[（(]/)[0]
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  function getCustomerMatchKeys(c) {
    const keys = new Set();
    const primary = normalizeCustomerBaseKey(c?.name);
    if (primary) keys.add(primary);
    const shortK = normalizeCustomerBaseKey(c?.shortName);
    if (shortK) keys.add(shortK);
    const rawIdK = String(c?.rawId || "").trim().toUpperCase();
    if (rawIdK) keys.add(`ID:${rawIdK}`);
    return keys;
  }

  function hasCountryConflict(a, b) {
    const ca = String(a?.country || "").replace(/\s+/g, "").toUpperCase();
    const cb = String(b?.country || "").replace(/\s+/g, "").toUpperCase();
    if (!ca || !cb) return false;
    return !(ca === cb || ca.includes(cb) || cb.includes(ca));
  }

  function mergeSearchCustomers(rawList) {
    const list = Array.isArray(rawList) ? rawList : [];
    const coordItems = list.filter(c => c && c.hasCoords && c.lat != null && c.lng != null).map(c => Object.assign({}, c));
    const noCoordItems = list.filter(c => c && !c.hasCoords).map(c => Object.assign({}, c));
    const mergedKeys = [];

    // 僅將「缺座標 B-1 紀錄」安全合併到同主鍵且無國別衝突的「有座標地圖點」
    // 防呆：兩筆都有座標且座標不同者一律分開保留，絕不誤併
    const remainingNoCoord = [];
    for (let i = 0; i < noCoordItems.length; i++) {
      const nc = noCoordItems[i];
      const ncKeys = getCustomerMatchKeys(nc);
      const match = coordItems.find(cc => {
        if (hasCountryConflict(cc, nc)) return false;
        const ccKeys = getCustomerMatchKeys(cc);
        for (const k of ncKeys) {
          if (k && ccKeys.has(k)) return true;
        }
        return false;
      });
      if (match) {
        match.search_text = `${match.search_text || ""} ${nc.search_text || ""}`.trim();
        if (match.b1Index == null && nc.b1Index != null) match.b1Index = nc.b1Index;
        if (!match.grades && nc.grades) match.grades = nc.grades;
        if (!match.port && nc.port) match.port = nc.port;
        if (!match.note && nc.note) match.note = nc.note;
        if (!match.country && nc.country) match.country = nc.country;
        if (!match.region && nc.region) match.region = nc.region;
        const label = normalizeCustomerBaseKey(match.shortName || match.name);
        if (label && !mergedKeys.includes(label)) mergedKeys.push(label);
      } else {
        remainingNoCoord.push(nc);
      }
    }

    // 對同樣有座標的重複項做防呆：僅在座標幾乎完全相同時才不重複列出，座標不同則全部保留
    const finalCoord = [];
    for (let i = 0; i < coordItems.length; i++) {
      const cc = coordItems[i];
      const dupSameSpot = finalCoord.find(ex => {
        const sameSpot = Math.abs(Number(ex.lat) - Number(cc.lat)) <= 0.0001 && Math.abs(Number(ex.lng) - Number(cc.lng)) <= 0.0001;
        if (!sameSpot || hasCountryConflict(ex, cc)) return false;
        const exKeys = getCustomerMatchKeys(ex);
        for (const k of getCustomerMatchKeys(cc)) {
          if (k && exKeys.has(k)) return true;
        }
        return false;
      });
      if (!dupSameSpot) finalCoord.push(cc);
    }

    window.__B5_LAST_MERGED_CUSTOMERS__ = mergedKeys;
    return [...finalCoord, ...remainingNoCoord];
  }

  function bindSearchBox() {
    const input = document.getElementById("b5VectorSearchInput");
    const dd = document.getElementById("b5VectorSearchDropdown");
    const shell = document.getElementById("b5VectorMapShell");
    if (!input || !dd || input._b5Bound) return;
    input._b5Bound = true;

    // Portal：將下拉選單移至 #b5VectorMapShell 直接子層（排在工具列之後），徹底脫離 backdrop-blur 堆疊脈絡
    const ensureDropdownPortal = () => {
      if (shell && dd.parentElement !== shell) {
        shell.appendChild(dd);
      }
      dd.style.position = "absolute";
      dd.style.zIndex = "1200";
      dd.style.backgroundColor = "#ffffff";
      dd.style.maxHeight = "256px";
      dd.style.overflowY = "auto";
      dd.style.overflowX = "hidden";
      dd.style.pointerEvents = "auto";
      dd.style.right = "auto";
    };

    const positionDropdown = () => {
      if (!shell) return;
      ensureDropdownPortal();
      const inputRect = input.getBoundingClientRect();
      const shellRect = shell.getBoundingClientRect();
      if (!shellRect.width || !inputRect.width) return;
      const top = Math.round(inputRect.bottom - shellRect.top + 4);
      const rawLeft = Math.round(inputRect.left - shellRect.left);
      const maxAvail = Math.max(160, Math.round(shellRect.width - Math.max(0, rawLeft) - 8));
      const desiredWidth = Math.max(Math.round(inputRect.width), Math.min(340, Math.round(shellRect.width - 16)));
      const finalWidth = Math.max(160, Math.min(desiredWidth, maxAvail));
      const left = Math.max(8, Math.min(rawLeft, Math.round(shellRect.width - finalWidth - 8)));
      dd.style.top = `${top}px`;
      dd.style.left = `${left}px`;
      dd.style.width = `${finalWidth}px`;
    };

    ensureDropdownPortal();

    const renderResults = (qRaw) => {
      syncDbEntities();
      const q = String(qRaw || "").trim().toLowerCase();
      if (!q) {
        dd.classList.add("hidden");
        return;
      }
      const pHits = state.ports.filter(p => p.search_text.includes(q)).slice(0, 6);
      const mergedCustomers = mergeSearchCustomers(state.customers);
      const cHits = mergedCustomers.filter(c => c.search_text.includes(q)).slice(0, 6);
      const mHits = state.mills.filter(m => m.search_text.includes(q)).slice(0, 5);
      const mergedLookup = new Map(cHits.map(x => [`customer:${x.id}`, x]));

      const groupHtml = (label, arr, icon, uidFn, subFn) => {
        if (!arr.length) return "";
        return `<div class="px-2.5 pt-2 pb-1 text-[10px] font-extrabold text-slate-500 uppercase tracking-wide">${label}</div>` +
          arr.map(x => `<button type="button" data-search-uid="${safeEsc(uidFn(x))}" class="w-full text-left px-2.5 py-1.5 hover:bg-blue-50 flex items-center justify-between gap-2 text-xs">
            <span class="min-w-0 truncate font-bold text-slate-900">${icon} ${safeEsc(x.name)}</span>
            <span class="text-[10px] text-slate-500 shrink-0 whitespace-nowrap">${safeEsc(subFn(x))}</span>
          </button>`).join("");
      };

      const content =
        groupHtml("港口（含觀察港）", pHits, "⚓", x => `port:${x.port_id}`, x => x.is_watchlist ? `${x.port_id}·觀察` : x.port_id) +
        groupHtml("客戶", cHits, "🏢", x => `customer:${x.id}`, x => !x.hasCoords ? "缺座標·開B-1" : (x.is_dormant ? "休眠" : x.country)) +
        groupHtml("鋼廠", mHits, "🏭", x => `mill:${x.id}`, x => x.country);

      dd.innerHTML = content || `<div class="p-3 text-xs text-slate-500 text-center">找不到符合「${safeEsc(qRaw)}」的港口／客戶／鋼廠</div>`;
      dd.classList.remove("hidden");
      positionDropdown();
      dd.querySelectorAll("[data-search-uid]").forEach(btn => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const uid = btn.getAttribute("data-search-uid");
          const item = mergedLookup.get(uid) || findItemByUid(uid);
          dd.classList.add("hidden");
          if (item) {
            input.value = item.name;
            focusAndOpenItem(item);
          }
        });
      });
    };

    input.addEventListener("input", () => renderResults(input.value));
    input.addEventListener("focus", () => { if (input.value.trim()) renderResults(input.value); });
    window.addEventListener("resize", () => {
      if (!dd.classList.contains("hidden")) positionDropdown();
    });
    window.addEventListener("scroll", () => {
      if (!dd.classList.contains("hidden")) positionDropdown();
    }, true);
    document.addEventListener("click", (e) => {
      if (!dd.contains(e.target) && e.target !== input) dd.classList.add("hidden");
    });
  }

  function bindToolbarControls() {
    document.querySelectorAll("[data-b5-style]").forEach(btn => {
      if (btn._b5Bound) return;
      btn._b5Bound = true;
      btn.addEventListener("click", () => setBasemapStyle(btn.getAttribute("data-b5-style")));
    });
    document.querySelectorAll("[data-b5-region]").forEach(btn => {
      if (btn._b5Bound) return;
      btn._b5Bound = true;
      btn.addEventListener("click", () => focusRegion(btn.getAttribute("data-b5-region")));
    });
    document.querySelectorAll("[data-b5-layer]").forEach(btn => {
      if (btn._b5Bound) return;
      btn._b5Bound = true;
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-b5-layer");
        state.layers[key] = !state.layers[key];
        syncLayerToggleButtons();
        refreshGeoJsonData();
      });
    });
    const globeBtn = document.getElementById("b5GlobeToggleBtn");
    if (globeBtn && !globeBtn._b5Bound) {
      globeBtn._b5Bound = true;
      globeBtn.addEventListener("click", toggleProjection);
    }
    const arcsBtn = document.getElementById("b5ArcsToggleBtn");
    if (arcsBtn && !arcsBtn._b5Bound) {
      arcsBtn._b5Bound = true;
      arcsBtn.addEventListener("click", () => {
        state.layers.arcs = !state.layers.arcs;
        syncEncodingAndArcButtons();
        refreshArcsLayer();
      });
    }
    document.querySelectorAll("[data-b5-color-mode]").forEach(btn => {
      if (btn._b5Bound) return;
      btn._b5Bound = true;
      btn.addEventListener("click", () => {
        state.colorMode = btn.getAttribute("data-b5-color-mode") === "uncontacted" ? "uncontacted" : "barrier";
        syncEncodingAndArcButtons();
        refreshGeoJsonData();
      });
    });
    document.querySelectorAll("[data-b5-sort]").forEach(btn => {
      if (btn._b5Bound) return;
      btn._b5Bound = true;
      btn.addEventListener("click", () => {
        state.sortMode = btn.getAttribute("data-b5-sort") || "tonnage";
        syncEncodingAndArcButtons();
        renderLeftRadarPanel();
      });
    });
    const collapseBtn = document.getElementById("b5LeftPanelCollapseBtn");
    if (collapseBtn && !collapseBtn._b5Bound) {
      collapseBtn._b5Bound = true;
      collapseBtn.addEventListener("click", () => {
        state.leftPanelCollapsed = !state.leftPanelCollapsed;
        syncLeftPanelUI();
      });
    }
    const expandBtn = document.getElementById("b5LeftPanelExpandBtn");
    if (expandBtn && !expandBtn._b5Bound) {
      expandBtn._b5Bound = true;
      expandBtn.addEventListener("click", () => {
        state.leftPanelCollapsed = false;
        syncLeftPanelUI();
      });
    }
    const rulesBtn = document.getElementById("b5RulesBtn");
    const rulesPop = document.getElementById("b5RulesPopover");
    if (rulesBtn && rulesPop && !rulesBtn._b5Bound) {
      rulesBtn._b5Bound = true;
      rulesBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        rulesPop.classList.toggle("hidden");
      });
      document.addEventListener("click", (e) => {
        if (!rulesPop.contains(e.target) && e.target !== rulesBtn) rulesPop.classList.add("hidden");
      });
    }
    if (!document._b5EscBound) {
      document._b5EscBound = true;
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeDetailDrawer();
      });
    }
    bindSearchBox();
    syncLayerToggleButtons();
    syncStyleAndProjButtons();
    syncEncodingAndArcButtons();
    syncLeftPanelUI();
  }

  function bindMapInteractions(map) {
    const hoverLayers = ["b5-ports", "b5-customers", "b5-mills"];
    map.on("mouseenter", "b5-clusters", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "b5-clusters", () => { map.getCanvas().style.cursor = ""; });

    // MapLibre GL JS v5: getClusterExpansionZoom returns a Promise (callback removed!)
    async function handleClusterClick(f, point) {
      const cid = f?.properties?.cluster_id;
      const src = map.getSource("b5-points");
      if (!src || cid == null) return;
      try {
        const expZoom = await src.getClusterExpansionZoom(cid);
        const curZoom = map.getZoom();
        if (typeof expZoom === "number" && expZoom > curZoom + 0.3 && curZoom < 8.5) {
          map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(10, expZoom + 0.4), duration: 450 });
          return;
        }
      } catch (err) {
        console.error("[B-5 Map] getClusterExpansionZoom 失敗:", err);
      }
      // Fallback: coincident / high-zoom cluster -> open mini picker list
      try {
        const leaves = await src.getClusterLeaves(cid, 25, 0);
        const items = (leaves || [])
          .map(lf => findItemByUid(lf?.properties?.uid))
          .filter(Boolean);
        if (items.length === 1) focusAndOpenItem(items[0]);
        else if (items.length > 1) showOverlapPicker(items, point);
      } catch (err) {
        console.error("[B-5 Map] getClusterLeaves 失敗:", err);
      }
    }

    hoverLayers.forEach(layerId => {
      map.on("mouseenter", layerId, (e) => {
        map.getCanvas().style.cursor = "pointer";
        const f = e.features?.[0];
        if (!f || state.isMobile()) return;
        const p = f.properties || {};
        if (!state.hoveredPopup) {
          state.hoveredPopup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: "b5-hover-tip" });
        }
        state.hoveredPopup
          .setLngLat(f.geometry.coordinates)
          .setHTML(`<div style="font-size:11px;font-weight:700;color:#0f172a;white-space:nowrap;">${safeEsc(p.name)} <span style="color:#64748b;font-weight:500;">${safeEsc(p.subtitle || "")}</span></div>`)
          .addTo(map);
      });
      map.on("mouseleave", layerId, () => {
        map.getCanvas().style.cursor = "";
        if (state.hoveredPopup) state.hoveredPopup.remove();
      });
    });

    // Hover tooltip on Kaohsiung (TWKHH) great-circle radial arcs
    map.on("mousemove", "b5-kaohsiung-arcs", (e) => {
      map.getCanvas().style.cursor = "pointer";
      const f = e.features?.[0];
      if (!f || !window.maplibregl) return;
      const p = f.properties || {};
      if (!state.arcHoverPopup) {
        state.arcHoverPopup = new window.maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
      }
      const distStr = p.dist_km != null ? Number(p.dist_km).toLocaleString("en-US") : "—";
      state.arcHoverPopup
        .setLngLat(e.lngLat)
        .setHTML(`<div style="font-size:11px;line-height:1.4;color:#0f172a;max-width:240px;">
          <div style="font-weight:800;">高雄（TWKHH）→ ${safeEsc(p.target_name || "目標點")}</div>
          <div>直線距離：<b>${distStr} km</b> <span style="color:#64748b;">（直線估算，非實際航線）</span></div>
          <div style="color:#475569;">${safeEsc(p.freight_text || "運費待查／本機私有層補登")}</div>
        </div>`)
        .addTo(map);
    });
    map.on("mouseleave", "b5-kaohsiung-arcs", () => {
      map.getCanvas().style.cursor = "";
      if (state.arcHoverPopup) state.arcHoverPopup.remove();
    });

    // Single authoritative click handler to avoid same-tick close race condition
    map.on("click", (e) => {
      const interactiveLayers = ["b5-clusters", "b5-cluster-count", ...hoverLayers].filter(id => map.getLayer(id));
      const features = map.queryRenderedFeatures(e.point, { layers: interactiveLayers });
      if (!features || features.length === 0) {
        closeDetailDrawer();
        return;
      }
      const clusterFeat = features.find(f => f.layer.id === "b5-clusters" || f.layer.id === "b5-cluster-count");
      if (clusterFeat) {
        handleClusterClick(clusterFeat, e.point);
        return;
      }
      const uniq = [];
      const seen = new Set();
      features.forEach(f => {
        const uid = f.properties?.uid;
        if (!uid || seen.has(uid)) return;
        seen.add(uid);
        const item = findItemByUid(uid);
        if (item) uniq.push(item);
      });
      if (uniq.length === 1) {
        focusAndOpenItem(uniq[0]);
      } else if (uniq.length > 1) {
        showOverlapPicker(uniq, e.point);
      }
    });
  }

  async function initB5VectorMap() {
    bindToolbarControls();
    if (!state.dataLoaded) {
      await loadPortBenchAndAlerts();
      if (typeof window.renderS0Zone1UrgentBar === "function") window.renderS0Zone1UrgentBar();
    }
    const container = document.getElementById("map");
    if (!container) return;

    if (state.map) {
      refreshGeoJsonData();
      setTimeout(() => { try { state.map.resize(); } catch (_) {} }, 60);
      return;
    }

    try {
      await ensureMapLibreLoaded();
    } catch (err) {
      renderFallbackList(container, err?.message || "MapLibre CDN 無法載入");
      return;
    }

    try {
      const map = new window.maplibregl.Map({
        container,
        style: BASEMAP_STYLES[state.activeStyle].url,
        center: REGION_VIEWS.ALL.center,
        zoom: REGION_VIEWS.ALL.zoom,
        attributionControl: true
      });
      map.addControl(new window.maplibregl.NavigationControl({ showCompass: true }), "bottom-right");
      map.on("load", () => {
        attachCustomLayers(map);
        bindMapInteractions(map);
        renderLeftRadarPanel();
        map.on("moveend", () => {
          if (state.selectedFeature) updateFocusHighlight(state.selectedFeature);
          renderLeftRadarPanel();
          if (state.layers.arcs) refreshArcsLayer();
        });
        setTimeout(() => { try { map.resize(); } catch (_) {} }, 100);
      });
      map.on("error", (ev) => {
        // Non-blocking: rail tile failures or transient vector tile errors must not crash the map
        const srcId = ev?.sourceId || "";
        if (srcId === "b5-railway-src") return;
      });
      state.map = map;
      updateLayerSummaryBadge();
    } catch (err) {
      renderFallbackList(container, err?.message || "WebGL 初始化失敗");
    }
  }

  function resizeB5VectorMap() {
    if (state.map) {
      setTimeout(() => { try { state.map.resize(); } catch (_) {} }, 80);
    }
  }

  function jumpToB5Port(portId) {
    const pid = String(portId || "").toUpperCase();
    if (typeof window.switchView === "function") window.switchView("map");
    if (typeof window.setB5SubTab === "function") window.setB5SubTab("MAP");
    initB5VectorMap().then(() => {
      const target = state.ports.find(p => p.port_id === pid);
      if (target) focusAndOpenItem(target);
    });
  }

  function b5ReturnToMap() {
    hideReturnToMapBanner();
    const snap = state.returnState;
    state.returnState = null;
    if (typeof window.switchView === "function") window.switchView("map");
    if (typeof window.setB5SubTab === "function") window.setB5SubTab("MAP");
    initB5VectorMap().then(() => {
      if (!snap) return;
      state.layers = Object.assign({}, state.layers, snap.layers || {});
      syncLayerToggleButtons();
      refreshGeoJsonData();
      if (snap.style && snap.style !== state.activeStyle) setBasemapStyle(snap.style);
      if (snap.projection && snap.projection !== state.projection) {
        state.projection = snap.projection;
        syncStyleAndProjButtons();
      }
      if (state.map && snap.center) {
        state.map.jumpTo({ center: snap.center, zoom: snap.zoom });
      }
      if (snap.item) openDetailDrawer(snap.item);
    });
  }

  // Expose compatibility APIs so existing modules never throw
  window.B5VectorMap = {
    init: initB5VectorMap,
    resize: resizeB5VectorMap,
    refresh: refreshGeoJsonData,
    syncDb: () => { syncDbEntities(); refreshGeoJsonData(); },
    setStyle: setBasemapStyle,
    toggleProjection,
    focusRegion,
    jumpToPort: jumpToB5Port,
    returnToMap: b5ReturnToMap,
    getActiveCriticalPortAlerts,
    loadData: loadPortBenchAndAlerts
  };
  window.initMap = initB5VectorMap;
  window.renderMapMarkers = refreshGeoJsonData;
  window.focusMapRegion = focusRegion;
  window.applyB5TileLayer = () => null;
  window.openB5DetailDrawer = openDetailDrawer;
  window.closeB5DetailDrawer = closeDetailDrawer;
  window.jumpToB5Port = jumpToB5Port;
  window.b5ReturnToMap = b5ReturnToMap;
  window.getB5ActiveCriticalPortAlerts = getActiveCriticalPortAlerts;
  window.clearMapRadiusRings = () => {};
  window.toggleB5KaohsiungRoutes = () => {
    state.layers.arcs = !state.layers.arcs;
    syncEncodingAndArcButtons();
    refreshArcsLayer();
  };
  window.toggleB5TripRouteLayer = () => {};
  window.renderB5KaohsiungRoutes = refreshArcsLayer;

  // Preload port data quietly for S-0 urgent bar without loading MapLibre CDN
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      loadPortBenchAndAlerts().then(() => {
        if (typeof window.renderS0Zone1UrgentBar === "function") window.renderS0Zone1UrgentBar();
      });
    });
  } else {
    loadPortBenchAndAlerts().then(() => {
      if (typeof window.renderS0Zone1UrgentBar === "function") window.renderS0Zone1UrgentBar();
    });
  }
})();
