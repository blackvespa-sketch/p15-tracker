// js/calc-cr.js - V8.0 115/4Q 全鋼種接單範圍完整檢核矩陣版（A-1 / A-2 / A-3 共用引擎）
let crEngineInitialized = false;

function normalizeCode(str) {
  return String(str).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// 115/4Q CR 產品接單範圍完整規則庫（依優先順序比對，最精確牌號排在最前面）
const SPEC_MATRIX_115Q4 = [
  {
    id: "SPP",
    label: "SPP (搪瓷鋼片)",
    patterns: ["SPP"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.40, maxT: 0.59, minW: 850, maxW: 1219, note: "大片料用途請訂內徑 610 mm、Min. Label Weight ≥ 10 MT 以減少絞痕" },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.60, maxT: 0.90, minW: 850, maxW: 1500, note: "大片料用途請訂內徑 610 mm、Min. Label Weight ≥ 10 MT 以減少絞痕" },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.91, maxT: 1.00, minW: 850, maxW: 1380, note: "大片料用途請訂內徑 610 mm、Min. Label Weight ≥ 10 MT 以減少絞痕" },
      { route: "CAL", surf: "UE", rough: "35", minT: 1.01, maxT: 1.20, minW: 850, maxW: 1350, note: "大片料用途請訂內徑 610 mm、Min. Label Weight ≥ 10 MT 以減少絞痕" },
      { route: "CAL", surf: "UE", rough: "35", minT: 1.21, maxT: 1.40, minW: 850, maxW: 1280, note: "大片料用途請訂內徑 610 mm、Min. Label Weight ≥ 10 MT 以減少絞痕" },
      { route: "CAL", surf: "UE", rough: "35", minT: 1.41, maxT: 2.00, minW: 850, maxW: 1350, note: "大片料用途請訂內徑 610 mm、Min. Label Weight ≥ 10 MT 以減少絞痕" }
    ]
  },
  {
    id: "SEDDQ",
    label: "SEDDQ (DC06 / DC07 / JSC260G / SPCG-SD MR)",
    patterns: ["DC06", "DC07", "JSC260G", "SPCG-SD MR", "SEDDQ"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1676, note: "含硼鋼寬至 1676 mm（一般 1500 mm）" },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 0.79, minW: 850, maxW: 1776, note: "含鈦鋼寬至 1776 mm" },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.80, maxT: 1.00, minW: 850, maxW: 1830, note: "含鈦鋼寬至 1830 mm（含硼鋼限 1676 mm）" },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1400 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.70, maxT: 1.00, minW: 850, maxW: 1676 }
    ]
  },
  {
    id: "JIS_DDQ_BA_CAL",
    label: "JIS 深衝鋼 (SPCE-SD / SPCF-SD)",
    patterns: ["SPCE", "SPCF"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.51, maxT: 0.59, minW: 850, maxW: 1350 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1500 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 0.79, minW: 850, maxW: 1776, note: "含鈦鋼至 1776 mm（含硼鋼限 1676 mm）" },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.80, maxT: 1.60, minW: 850, maxW: 1830, note: "0.80~1.00 含硼鋼限 1676 mm" },
      { route: "CAL", surf: "UE", rough: "35", minT: 1.61, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "BA",  surf: "UE", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "BA",  surf: "UE", rough: "35", minT: 0.41, maxT: 3.20, minW: 780, maxW: 1250, note: "D3BF 2.00~3.20 mm 成品切邊寬度上限 1245 mm" },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.51, maxT: 0.59, minW: 850, maxW: 1350 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1400 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "BA",  surf: "GP", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "BA",  surf: "GP", rough: "35", minT: 0.41, maxT: 3.20, minW: 780, maxW: 1250 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.51, maxT: 0.59, minW: 850, maxW: 1325 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1400 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1676 }
    ]
  },
  {
    id: "EDDS_DC05",
    label: "EDDQ (ASTM EDDS / EN DC05 / SPCG-SD / JSC270F)",
    patterns: ["EDDS", "DC05", "SPCG", "JSC270F", "JSC 270F"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.51, maxT: 0.59, minW: 850, maxW: 1350 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1500 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 0.79, minW: 850, maxW: 1776, note: "含鈦鋼至 1776 mm（含硼鋼限 1676 mm）" },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.80, maxT: 1.60, minW: 850, maxW: 1830, note: "0.80~1.00 含硼鋼限 1676 mm" },
      { route: "CAL", surf: "UE", rough: "35", minT: 1.61, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.51, maxT: 0.59, minW: 850, maxW: 1350 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1400 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.51, maxT: 0.59, minW: 850, maxW: 1325 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1400 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.70, maxT: 1.00, minW: 850, maxW: 1676 }
    ]
  },
  {
    id: "DDQ_DDS_DC04",
    label: "DDQ (ASTM DDS / A963 DDD / EN DC04 / JSC270E)",
    patterns: ["DDS", "DC04", "DDD", "JSC270E", "JSC 270E", "DDQ"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.51, maxT: 0.59, minW: 850, maxW: 1350 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1500 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 0.79, minW: 850, maxW: 1776, note: "含鈦鋼至 1776 mm（含硼鋼限 1676 mm）" },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.80, maxT: 1.60, minW: 850, maxW: 1830, note: "0.80~1.00 含硼鋼限 1676 mm" },
      { route: "CAL", surf: "UE", rough: "35", minT: 1.61, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.51, maxT: 0.59, minW: 850, maxW: 1350 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1400 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.51, maxT: 0.59, minW: 850, maxW: 1325 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1400 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1676 }
    ]
  },
  {
    id: "JIS_SPCD",
    label: "JIS SPCD-SD (D2-F)",
    patterns: ["SPCD"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.41, maxT: 0.49, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.50, maxT: 0.59, minW: 850, maxW: 1410 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1630 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 0.79, minW: 850, maxW: 1750, note: "1751~1825 mm 須個別詢單" },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.80, maxT: 1.60, minW: 850, maxW: 1830 },
      { route: "CAL", surf: "UE", rough: "35", minT: 1.61, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "BA",  surf: "UE", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "BA",  surf: "UE", rough: "35", minT: 0.41, maxT: 3.20, minW: 780, maxW: 1250 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.41, maxT: 0.59, minW: 850, maxW: 1410 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1524 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "BA",  surf: "GP", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "BA",  surf: "GP", rough: "35", minT: 0.41, maxT: 3.20, minW: 780, maxW: 1250 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.50, maxT: 0.59, minW: 850, maxW: 1525 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1575 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1676 }
    ]
  },
  {
    id: "DQ_DS_DC03",
    label: "DQ (ASTM A1008 DS / A620 / EN DC03 / JSC270D)",
    patterns: ["ASTM_DS", "DS TYPE", "A1008 DS", "A620", "DC03", "JSC270D", "DQ"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.41, maxT: 0.49, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.50, maxT: 0.59, minW: 850, maxW: 1410 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1630 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 0.79, minW: 850, maxW: 1750, note: "1751~1825 mm 須個別詢單" },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.80, maxT: 1.60, minW: 850, maxW: 1830 },
      { route: "CAL", surf: "UE", rough: "35", minT: 1.61, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.41, maxT: 0.59, minW: 850, maxW: 1410 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1524 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.41, maxT: 0.50, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.50, maxT: 0.59, minW: 850, maxW: 1525 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1575 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1676 }
    ]
  },
  {
    id: "SL250Y_290Y",
    label: "CSC SL250Y / SL290Y (亮面板 Code 25)",
    patterns: ["SL250", "SL290"],
    rules: [
      { route: "CAL", surf: "UE", rough: "25", minT: 0.60, maxT: 2.00, minW: 914, maxW: 1219 },
      { route: "CAL", surf: "GP", rough: "25", minT: 0.60, maxT: 2.00, minW: 914, maxW: 1219 },
      { route: "BA",  surf: "UE", rough: "25", minT: 2.01, maxT: 2.30, minW: 850, maxW: 1260, note: "BA 亮面 RQ4F" },
      { route: "BA",  surf: "UE", rough: "25", minT: 2.31, maxT: 2.50, minW: 850, maxW: 1160, note: "BA 亮面 RQ4F" },
      { route: "BA",  surf: "UE", rough: "25", minT: 2.51, maxT: 2.70, minW: 850, maxW: 1070, note: "BA 亮面 RQ4F" },
      { route: "BA",  surf: "UE", rough: "25", minT: 2.71, maxT: 3.00, minW: 850, maxW: 950,  note: "BA 亮面 RQ4F" }
    ]
  },
  {
    id: "SL330Y",
    label: "CSC SL330Y (亮面板 Code 25)",
    patterns: ["SL330"],
    rules: [
      { route: "CAL", surf: "UE", rough: "25", minT: 0.90, maxT: 2.20, minW: 914, maxW: 1219 },
      { route: "CAL", surf: "GP", rough: "25", minT: 0.90, maxT: 2.20, minW: 914, maxW: 1219 },
      { route: "BA",  surf: "UE", rough: "25", minT: 2.01, maxT: 2.30, minW: 850, maxW: 1260, note: "BA 亮面 RQ5F" },
      { route: "BA",  surf: "UE", rough: "25", minT: 2.31, maxT: 2.50, minW: 850, maxW: 1160, note: "BA 亮面 RQ5F" },
      { route: "BA",  surf: "UE", rough: "25", minT: 2.51, maxT: 2.70, minW: 850, maxW: 1070, note: "BA 亮面 RQ5F" },
      { route: "BA",  surf: "UE", rough: "25", minT: 2.71, maxT: 3.00, minW: 850, maxW: 950,  note: "BA 亮面 RQ5F" }
    ]
  },
  {
    id: "SL370Y_380Y",
    label: "CSC SL370Y / SL380Y (亮面板 Code 25)",
    patterns: ["SL370", "SL380"],
    rules: [
      { route: "CAL", surf: "UE", rough: "25", minT: 0.90, maxT: 2.00, minW: 914, maxW: 1260 },
      { route: "CAL", surf: "GP", rough: "25", minT: 0.90, maxT: 2.00, minW: 914, maxW: 1260 }
    ]
  },
  {
    id: "SL420Y",
    label: "CSC SL420Y (亮面板 Code 25)",
    patterns: ["SL420"],
    rules: [
      { route: "CAL", surf: "UE", rough: "25", minT: 1.00, maxT: 2.00, minW: 914, maxW: 1219 },
      { route: "CAL", surf: "GP", rough: "25", minT: 1.00, maxT: 2.00, minW: 914, maxW: 1219 }
    ]
  },
  {
    id: "HSLAS_340LA",
    label: "HSLAS Gr.50/55/60 / HC340LA / CR340LA / JSC440R",
    patterns: ["HSLAS", "HC340LA", "CR340LA", "JSC440R"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1505 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1450 }
    ]
  },
  {
    id: "HC260LA",
    label: "EN HC260LA",
    patterns: ["HC260LA"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.50, maxT: 2.00, minW: 850, maxW: 1500 }
    ]
  },
  {
    id: "HC300LA",
    label: "EN HC300LA",
    patterns: ["HC300LA"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1505 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.70, maxT: 1.00, minW: 850, maxW: 1450 },
      { route: "CAL", surf: "GP", rough: "35", minT: 1.01, maxT: 1.40, minW: 850, maxW: 1510 },
      { route: "CAL", surf: "GP", rough: "35", minT: 1.41, maxT: 2.00, minW: 850, maxW: 1450 }
    ]
  },
  {
    id: "HC380LA",
    label: "CR380LA / EN HC380LA",
    patterns: ["HC380LA", "CR380LA"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1520, note: "非 1.0~1.4 mm 區間一般寬限 1350 mm；1.5 mm 可至 1500 mm" }
    ]
  },
  {
    id: "HC420LA",
    label: "CR420LA / EN HC420LA",
    patterns: ["HC420LA", "CR420LA"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.60, maxT: 2.00, minW: 850, maxW: 1350 },
      { route: "CAL", surf: "GP", rough: "35", minT: 0.70, maxT: 2.00, minW: 850, maxW: 1350 }
    ]
  },
  {
    id: "HC220P_YP",
    label: "CR170YP / CR210YP / JSC340P / EN HC220P",
    patterns: ["CR170YP", "CR210YP", "JSC340P", "HC220P"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.60, maxT: 2.00, minW: 850, maxW: 1520 },
      { route: "CAL", surf: "GE", rough: "35", minT: 0.60, maxT: 1.00, minW: 850, maxW: 1500 }
    ]
  },
  {
    id: "SPFC340",
    label: "SPFC 340 / JSC340W",
    patterns: ["SPFC 340", "SPFC340", "JSC340W"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 1.60, minW: 914, maxW: 1676, note: "高強度鋼 3CAL 寬度限制 ≥ 914 mm" },
      { route: "CAL", surf: "UE", rough: "35", minT: 1.61, maxT: 2.00, minW: 914, maxW: 1524, note: "高強度鋼 3CAL 寬度限制 ≥ 914 mm" }
    ]
  },
  {
    id: "SPFC370_440",
    label: "SPFC 370 / 390 / 440 / JSC370W~440W",
    patterns: ["SPFC 370", "SPFC370", "SPFC 390", "SPFC390", "SPFC 440", "SPFC440", "JSC370W", "JSC390W", "JSC440W"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 2.00, minW: 914, maxW: 1400 }
    ]
  },
  {
    id: "SPFC490_590",
    label: "SPFC 490 / 540 / 590 / JSC490W",
    patterns: ["SPFC 490", "SPFC490", "SPFC 540", "SPFC540", "SPFC 590", "SPFC590", "JSC490W"],
    rules: [
      { route: "CAL", surf: "UE", rough: "35", minT: 0.80, maxT: 2.00, minW: 850, maxW: 1219, note: "SPFC 490 寬度下限為 914 mm" }
    ]
  },
  {
    id: "SS33_CF",
    label: "ASTM A1008 SS Gr.33 / CF370R / CF390R",
    patterns: ["SS33", "SS GRADE 33", "CF370", "CF390"],
    rules: [
      { route: "BA",  surf: "UE", rough: "35", minT: 0.55, maxT: 2.50, minW: 850, maxW: 1260 }
    ]
  },
  {
    id: "SAE1012_SPAC",
    label: "SAE 1012 / SPA-C / CW205YE (亮面板 Code 25)",
    patterns: ["SAE1012", "SAE 1012", "SPA-C", "CW205YE"],
    rules: [
      { route: "BA",  surf: "UE", rough: "25", minT: 0.50, maxT: 2.00, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "UE", rough: "25", minT: 0.50, maxT: 2.00, minW: 850, maxW: 1250, note: "CAL 僅限 SAE 1012" }
    ]
  },
  {
    id: "HIGH_CARBON",
    label: "中高碳鋼 (S35CM / S45CM / S50CM / A684-1065 / 1070)",
    patterns: ["S35CM", "S45CM", "S50CM", "S60CM", "A684"],
    rules: [
      { route: "BA",  surf: "UE", rough: "35", minT: 0.40, maxT: 0.49, minW: 890, maxW: 914,  note: "硬度 > 85 HRB 不接 Code 35" },
      { route: "BA",  surf: "UE", rough: "35", minT: 0.50, maxT: 0.99, minW: 890, maxW: 1000, note: "硬度 > 85 HRB 不接 Code 35" },
      { route: "BA",  surf: "UE", rough: "35", minT: 1.00, maxT: 2.50, minW: 850, maxW: 1000, note: "S50CM 1.00~2.00 mm 可至 1219 mm；A684-1070 限 950 mm" },
      { route: "BA",  surf: "UE", rough: "25", minT: 0.40, maxT: 0.49, minW: 890, maxW: 914 },
      { route: "BA",  surf: "UE", rough: "25", minT: 0.50, maxT: 0.99, minW: 890, maxW: 1000 },
      { route: "BA",  surf: "UE", rough: "25", minT: 1.00, maxT: 2.50, minW: 850, maxW: 1000 },
      { route: "BA",  surf: "UE", rough: "20", minT: 0.40, maxT: 0.49, minW: 890, maxW: 914 },
      { route: "BA",  surf: "UE", rough: "20", minT: 0.50, maxT: 0.99, minW: 890, maxW: 1000 },
      { route: "BA",  surf: "UE", rough: "20", minT: 1.00, maxT: 2.50, minW: 850, maxW: 1000 }
    ]
  },
  {
    id: "CQ_GENERAL",
    label: "一般商業級 CQ (ASTM CS / SPCC / EN DC01 / A366 / JSC270C)",
    patterns: ["ASTM_CS", "CS TYPE", "A1008 CS", "SPCC", "DC01", "A366", "JSC270C", "CQ1", "CQ2", "CQS", "CQ"],
    rules: [
      // CAL 5600 (UE) Code 35
      { route: "CAL", surf: "UE", rough: "35", minT: 0.40, maxT: 0.49, minW: 850, maxW: 1250 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.50, maxT: 0.59, minW: 850, maxW: 1410 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.60, maxT: 0.69, minW: 850, maxW: 1630 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.70, maxT: 0.79, minW: 850, maxW: 1776 },
      { route: "CAL", surf: "UE", rough: "35", minT: 0.80, maxT: 1.60, minW: 850, maxW: 1830 },
      { route: "CAL", surf: "UE", rough: "35", minT: 1.61, maxT: 2.00, minW: 850, maxW: 1676 },
      { route: "CAL", surf: "UE", rough: "35", minT: 2.01, maxT: 2.30, minW: 945, maxW: 1300 },
      // BA 5600 (UE) Code 35 (CQS 走 CAL 除外)
      { route: "BA",  surf: "UE", rough: "35", minT: 0.20, maxT: 0.249, minW: 850, maxW: 1000, note: "SPCC-SD 每季限接 500 噸（CQS 僅走 CAL 不適用 BA）" },
      { route: "BA",  surf: "UE", rough: "35", minT: 0.25, maxT: 0.299, minW: 850, maxW: 1075, note: "CQS 僅走 CAL 不適用 BA" },
      { route: "BA",  surf: "UE", rough: "35", minT: 0.30, maxT: 0.34, minW: 850, maxW: 1100, note: "CQS 僅走 CAL 不適用 BA" },
      { route: "BA",  surf: "UE", rough: "35", minT: 0.35, maxT: 0.40, minW: 850, maxW: 1219, note: "CQS 僅走 CAL 不適用 BA" },
      { route: "BA",  surf: "UE", rough: "35", minT: 0.41, maxT: 3.20, minW: 760, maxW: 1250, note: "CQS 僅走 CAL（上限 2.30 mm）不適用 BA" },
      // CAL & BA 4600 (GP) Code 35
      { route: "CAL", surf: "GP", rough: "35", minT: 0.50, maxT: 1.60, minW: 850, maxW: 1350, note: "CQS 寬上限 1250 mm；T≥1.2 或 W≥1250 檢驗等級為 4620" },
      { route: "BA",  surf: "GP", rough: "35", minT: 0.30, maxT: 0.39, minW: 850, maxW: 1000 },
      { route: "BA",  surf: "GP", rough: "35", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "BA",  surf: "GP", rough: "35", minT: 0.41, maxT: 0.50, minW: 780, maxW: 1250 },
      { route: "BA",  surf: "GP", rough: "35", minT: 0.51, maxT: 3.20, minW: 780, maxW: 1260 },
      // Code 25 亮面板
      { route: "BA",  surf: "UE", rough: "25", minT: 0.30, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "BA",  surf: "UE", rough: "25", minT: 0.41, maxT: 2.00, minW: 780, maxW: 1250, note: "T > 1.6 mm 不保證清潔度" },
      { route: "CAL", surf: "UE", rough: "25", minT: 0.50, maxT: 1.59, minW: 850, maxW: 1250 },
      { route: "BA",  surf: "GP", rough: "25", minT: 0.30, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "BA",  surf: "GP", rough: "25", minT: 0.41, maxT: 2.00, minW: 780, maxW: 1250, note: "T > 1.6 mm 不保證清潔度" },
      // Code 20 超亮面板 (CQ1)
      { route: "BA",  surf: "UE", rough: "20", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "BA",  surf: "UE", rough: "20", minT: 0.41, maxT: 1.60, minW: 780, maxW: 1250 },
      { route: "BA",  surf: "GP", rough: "20", minT: 0.40, maxT: 0.40, minW: 850, maxW: 1219 },
      { route: "BA",  surf: "GP", rough: "20", minT: 0.41, maxT: 1.60, minW: 780, maxW: 1250 }
    ]
  }
];

function evaluateCrSpec115Q4(thickMm, widthMm, gradeCode, gradeName, cat, surfCode, roughCode) {
  const token = `${String(gradeCode || "")} ${String(gradeName || "")} ${String(cat || "")}`.toUpperCase();
  const matchedSpec = SPEC_MATRIX_115Q4.find(spec =>
    spec.patterns.some(p => token.includes(p.toUpperCase()))
  );

  // 若為未列入矩陣的特殊牌號，套用基礎邊界檢核並提示
  if (!matchedSpec) {
    if (thickMm < 0.20 || thickMm > 3.20 || widthMm < 760 || widthMm > 1830) {
      return {
        status: "err",
        routes: [],
        shortBadge: "❌ 超出接單範圍",
        messages: [`❌ 規格 ${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm 超出中鋼冷軋接單基本範圍（0.20~3.20 mm × 760~1830 mm）。`]
      };
    }
    return {
      status: "warn",
      routes: ["待確認"],
      shortBadge: "⚠️ 需核對專屬規範",
      messages: [`⚠️ 牌號「${gradeName || gradeCode}」未在自動對照表內，基本尺寸在 0.20~3.20 mm 內，報價前請核對 115/4Q 接單範圍表。`]
    };
  }

  // 篩選符合檢驗等級 (UE/GP/GE) 與表面粗糙度 (35/25/20) 的規則
  const candidateRules = matchedSpec.rules.filter(r => {
    const matchSurf = !surfCode || r.surf === surfCode;
    const matchRough = !roughCode || r.rough === roughCode;
    return matchSurf && matchRough;
  });

  const surfText = surfCode === "GE" ? "3600 (GE)" : (surfCode === "GP" ? "4600 (GP)" : "5600 (UE)");
  const roughText = roughCode ? `Code ${roughCode}` : "對應粗糙度";

  if (candidateRules.length === 0) {
    const availCombos = Array.from(new Set(matchedSpec.rules.map(r => `${r.surf} / Code ${r.rough}`))).join("、");
    return {
      status: "err",
      routes: [],
      shortBadge: "❌ 無此等級/表面",
      messages: [
        `❌ 【${matchedSpec.label}】在 115/4Q 規範中未開放「${surfText} / ${roughText}」接單。`,
        `💡 該鋼種可接單之檢驗等級與表面組合為：<b>${availCombos}</b>。`
      ]
    };
  }

  // 檢查厚寬度是否落在任一條可用產線規則內（允許 0.002 mm 浮點誤差）
  const hitRules = candidateRules.filter(r =>
    thickMm >= (r.minT - 0.002) &&
    thickMm <= (r.maxT + 0.002) &&
    widthMm >= (r.minW - 0.2) &&
    widthMm <= (r.maxW + 0.2)
  );

  if (hitRules.length > 0) {
    const routes = Array.from(new Set(hitRules.map(r => r.route)));
    const routeNames = routes.map(rt => rt === "CAL" ? "CR-CAL（連續退火）" : "CR-BA（罩式退火）").join(" 或 ");
    const notes = Array.from(new Set(hitRules.map(r => r.note).filter(Boolean)));
    const messages = [
      `✅ 符合 115/4Q 接單範圍：【${matchedSpec.label}】${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm（${surfText}${roughCode ? " / Code " + roughCode : ""}）。`,
      `💡 產製路由：可安排 <b>${routeNames}</b> 生產。`
    ];
    if (notes.length > 0) {
      messages.push(`📌 規範備註：${notes.join("；")}`);
    }
    if (widthMm >= 1700) {
      messages.push(`⚠️ 超寬板排程提示：寬度 ≥ 1,700 mm 需一併安排 ≥ 1,650 mm 搭接訂單，且每次排程需 ≥ 10 捲。`);
    }
    return {
      status: notes.length > 0 || widthMm >= 1700 ? "warn" : "ok",
      routes,
      shortBadge: `✅ ${routes.join("/")} 可製`,
      messages
    };
  }

  // 若尺寸不符，給出精確的超規原因與允許範圍
  const thickMatchedRules = candidateRules.filter(r =>
    thickMm >= (r.minT - 0.002) && thickMm <= (r.maxT + 0.002)
  );

  const minAllowedT = Math.min(...candidateRules.map(r => r.minT));
  const maxAllowedT = Math.max(...candidateRules.map(r => r.maxT));
  const allowedRoutesText = Array.from(new Set(candidateRules.map(r => r.route === "CAL" ? "CR-CAL" : "CR-BA"))).join(" / ");

  const errMsgs = [];
  if (thickMatchedRules.length > 0) {
    const wRanges = thickMatchedRules.map(r => `${r.route}: ${r.minW}~${r.maxW} mm`).join("；");
    errMsgs.push(`❌ 【${matchedSpec.label}】在厚度 ${thickMm.toFixed(3)} mm 下，允許接單寬度為 <b>${wRanges}</b>，目前輸入 ${widthMm.toFixed(1)} mm 超出可製範圍。`);
  } else {
    errMsgs.push(`❌ 【${matchedSpec.label}】（僅限 ${allowedRoutesText}，${surfText}${roughCode ? " / Code " + roughCode : ""}）可接單厚度範圍為 <b>${minAllowedT.toFixed(2)} ~ ${maxAllowedT.toFixed(2)} mm</b>，目前輸入 ${thickMm.toFixed(3)} mm 超出可製範圍。`);
  }

  return {
    status: "err",
    routes: [],
    shortBadge: "❌ 超出可製範圍",
    messages: errMsgs
  };
}

window.evaluateCrSpec115Q4 = evaluateCrSpec115Q4;

// 共用產製可行性與 BA/CAL 路由檢核函式（直接指定目標容器 ID）
function renderCapabilityAndCoilRules(alertId, coilId, thickMm, widthMm, gradeCode, cat, marketLabel, gradeName, surfCode, roughCode) {
  const alertEl = document.getElementById(alertId);
  const coilEl = document.getElementById(coilId);
  if (!alertEl) return;

  const res = evaluateCrSpec115Q4(thickMm, widthMm, gradeCode, gradeName, cat, surfCode, roughCode);

  if (res.status === "err") {
    alertEl.className = "p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-xs font-semibold leading-relaxed";
  } else if (res.status === "warn") {
    alertEl.className = "p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold leading-relaxed";
  } else {
    alertEl.className = "p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold leading-relaxed";
  }
  alertEl.innerHTML = res.messages.join("<br/>");

  if (coilEl) {
    let wtRule = "寬度 914~1219 mm：訂單重量上限最小值 ≥ 11 MT，下限最大值 ≤ 6 MT";
    if (widthMm < 914) wtRule = "寬度 < 914 mm：訂單重量上限最小值 ≥ 10 MT，下限最大值 ≤ 5 MT";
    else if (widthMm >= 1219 && widthMm < 1350) wtRule = "寬度 1219~1350 mm：訂單重量上限最小值 ≥ 12 MT，下限最大值 ≤ 7 MT";
    else if (widthMm >= 1350) wtRule = "寬度 ≥ 1350 mm：訂單重量上限最小值 ≥ 13 MT，下限最大值 ≤ 8 MT";

    coilEl.innerHTML = `
      <div class="font-bold text-slate-800">📦 115/4Q 鋼捲單重與內徑規範參考：</div>
      <div>• ${wtRule}（訂單上限減下限需 ≥ 3 MT）。</div>
      <div>• 內徑 (ID)：#1CAL 皆採 508 mm；#2/#3CAL 雙相鋼及 ≥ 0.6 mm 鈍面板可選 610 mm（SPP 大片料建議訂 610 mm 且單重 ≥ 10 MT）。</div>
    `;
  }
}

window.renderCapabilityAndCoilRules = renderCapabilityAndCoilRules;

async function initPricingEngine() {
  const statusEl = document.getElementById("pricingTableStatus");
  const gradeSelect = document.getElementById("calc-grade");
  if (!gradeSelect) return;

  const DEFAULT_CR_PRICING = {
    version: "115/4Q 接單範圍 + D-4 美加冷軋附價基準（完整版）",
    defaultBaseFob: 760,
    defaultFreight: 110,
    grades: [
      { code: "ASTM_CS", name: "ASTM A1008 CS TYPE A/B/C", cat: "CQ", UE: 0, GP: 10 },
      { code: "ASTM_DS", name: "ASTM A1008 DS TYPE A/B", cat: "DQ", UE: 15, GP: 25 },
      { code: "ASTM_DDS", name: "ASTM A1008 DDS", cat: "DDQ_TI", UE: 30, GP: 40 },
      { code: "ASTM_DDS_MOD", name: "ASTM A1008 DDS MOD.", cat: "DDQ_TI", UE: 35, GP: 45 },
      { code: "ASTM_EDDS", name: "ASTM A1008 EDDS", cat: "DDQ_TI", UE: 45, GP: 55 },
      { code: "HSLAS50", name: "ASTM A1008 HSLAS Gr. 50", cat: "HSLAS50", UE: 30, GP: 40 },
      { code: "HSLAS55", name: "ASTM A1008 HSLAS Gr. 55", cat: "HSLAS55", UE: 35, GP: 45 },
      { code: "HSLAS60", name: "ASTM A1008 HSLAS Gr. 60", cat: "HSLAS60", UE: 45, GP: 55 },
      { code: "SS33", name: "ASTM A1008 SS GRADE 33", cat: "SS33", UE: 10, GP: 20 },
      { code: "SL250Y", name: "CSC SL250Y", cat: "SL250", UE: 25, GP: 35 },
      { code: "SL330Y", name: "CSC SL330Y", cat: "SL330", UE: 35, GP: 45 },
      { code: "SL380Y", name: "CSC SL380Y", cat: "SL380", UE: 45, GP: 55 },
      { code: "SL420Y", name: "CSC SL420Y", cat: "SL420", UE: 55, GP: 65 },
      { code: "SPCC_CQ1", name: "JIS SPCC-SD (CQ1)", cat: "CQ", UE: 0, GP: 10 },
      { code: "SPCD_SD", name: "JIS SPCD-SD (D2-F)", cat: "DQ", UE: 15, GP: 25 },
      { code: "SPCE_SD", name: "JIS SPCE-SD (D3-F)", cat: "DDQ", UE: 30, GP: 40 },
      { code: "SPP", name: "JIS G3133 SPP (搪瓷鋼)", cat: "SPP", UE: 25, GP: 35 },
      { code: "DC01", name: "EN 10130 DC01", cat: "CQ", UE: 10, GP: 20 },
      { code: "DC03", name: "EN 10130 DC03", cat: "DQ", UE: 20, GP: 30 },
      { code: "DC04", name: "EN 10130 DC04", cat: "DDQ_TI", UE: 35, GP: 45 },
      { code: "DC05", name: "EN 10130 DC05", cat: "DDQ_TI", UE: 45, GP: 55 },
      { code: "DC06", name: "EN 10130 DC06 (SEDDQ)", cat: "SEDDQ", UE: 55, GP: 65 },
      { code: "HC260LA", name: "EN 10268 HC260LA", cat: "HC260LA", UE: 30, GP: 40 },
      { code: "HC300LA", name: "EN 10268 HC300LA", cat: "HC300LA", UE: 35, GP: 45 },
      { code: "HC340LA", name: "EN 10268 HC340LA", cat: "HC340LA", UE: 40, GP: 50 },
      { code: "HC420LA", name: "EN 10268 HC420LA", cat: "HC420LA", UE: 50, GP: 60 }
    ],
    sizeGeneral: [
      { minT: 0.3, maxT: 0.4, label: "0.3 ≤ T < 0.4 mm", extra: 37 },
      { minT: 0.4, maxT: 0.5, label: "0.4 ≤ T < 0.5 mm", extra: 20 },
      { minT: 0.5, maxT: 99.0, label: "0.5 ≤ T (標準基準)", extra: 0 }
    ],
    qtyDiscount: [
      { minQty: 1001, label: "WT ≥ 1,001 MT", discount: -3 },
      { minQty: 250, label: "250 ≤ WT ≤ 1,000 MT", discount: -2 },
      { minQty: 0, label: "WT < 250 MT", discount: 0 }
    ],
    processExtras: {
      "R20": 25,
      "R25": 15,
      "R29": 10,
      "Cut Edge": 10,
      "ID (Full Hard)": -15,
      "2D/4D Hardness": 10,
      "SD Hardness": 5,
      "1/4 JIS Table A": 15,
      "ASCF": 10,
      "表面品級 GE": 20,
      "包裝碼 5PB68": 5,
      "包裝碼 5PB37": 5
    }
  };

  let pData = JSON.parse(JSON.stringify(DEFAULT_CR_PRICING));
  let loadedSource = "內建附價基準表";

  try {
    const res = await fetch(`./data/pricing.json?t=${Date.now()}`);
    if (res.ok) {
      const extData = await res.json();
      if (extData.grades) {
        pData.grades = Object.entries(extData.grades).map(([k, v]) => ({
          code: k,
          name: v.name || k,
          cat: v.cat || "",
          UE: v.UE !== undefined ? v.UE : 0,
          GP: v.GP !== undefined ? v.GP : 10
        }));
      }
      if (extData.sizeGeneral) pData.sizeGeneral = extData.sizeGeneral;
      if (extData.sizeHighCarbon) pData.sizeHighCarbon = extData.sizeHighCarbon;
      if (extData.qtyDiscount) pData.qtyDiscount = extData.qtyDiscount;
      if (extData.processExtras) pData.processExtras = extData.processExtras;
      loadedSource = extData.meta?.title || "data/pricing.json";
    }
  } catch (err) {}

  pData.grades.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  window.PRICING_DATA = pData;
  window.PRICING_DATA.parsedGrades = pData.grades;

  gradeSelect.innerHTML = pData.grades.map((g, idx) => `<option value="${idx}">${g.name} (+${g.UE > 0 ? '$' + g.UE : '$0'})</option>`).join("");

  const procContainer = document.getElementById("processCheckboxList");
  if (procContainer && pData.processExtras) {
    procContainer.innerHTML = Object.entries(pData.processExtras).map(([pName, pVal]) => `
      <label class="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
        <input type="checkbox" class="proc-checkbox rounded text-blue-900" data-label="${pName}" data-extra="${pVal}" onchange="recalculatePrice(true)" />
        <span>${pName} (+$${pVal})</span>
      </label>`).join("");
  }

  const baseEl = document.getElementById("p-base");
  const freightEl = document.getElementById("p-freight");
  if (baseEl && !parseFloat(baseEl.value)) baseEl.value = 760;
  if (freightEl && !parseFloat(freightEl.value)) freightEl.value = 110;

  if (statusEl) statusEl.innerText = `✅ 已載入：${loadedSource}（共 ${pData.grades.length} 項牌號｜115/4Q 全鋼種檢核已啟用）`;
  crEngineInitialized = true;
  syncInitialUnits();
  recalculatePrice(true);
  if (typeof initEuPricing === 'function') initEuPricing();
}

function syncInitialUnits() {
  const thickMm = parseFloat(document.getElementById("calc-thick-mm")?.value) || 1.5;
  const thickInEl = document.getElementById("calc-thick-in");
  if (thickInEl && !thickInEl.value) {
    thickInEl.value = (thickMm / 25.4).toFixed(4);
  }
}

function onGaugeChange() {
  const val = parseFloat(document.getElementById("calc-gauge")?.value);
  if (!val) return;
  document.getElementById("calc-thick-mm").value = val.toFixed(3);
  document.getElementById("calc-thick-in").value = (val / 25.4).toFixed(4);
  recalculatePrice(true);
}

function onThickInchInput() {
  const inch = parseFloat(document.getElementById("calc-thick-in")?.value);
  if (inch > 0) {
    document.getElementById("calc-thick-mm").value = (inch * 25.4).toFixed(3);
    const gEl = document.getElementById("calc-gauge");
    if (gEl) gEl.value = "";
    recalculatePrice(true);
  }
}

function onThickMmInput() {
  const mm = parseFloat(document.getElementById("calc-thick-mm")?.value);
  if (mm > 0) {
    document.getElementById("calc-thick-in").value = (mm / 25.4).toFixed(4);
    const gEl = document.getElementById("calc-gauge");
    if (gEl) gEl.value = "";
    recalculatePrice(true);
  }
}

function onWidthPresetChange() {
  const val = parseFloat(document.getElementById("calc-width-preset")?.value);
  if (!val) return;
  document.getElementById("calc-width-mm").value = val.toFixed(1);
  document.getElementById("calc-width-in").value = (val / 25.4).toFixed(2);
  recalculatePrice(true);
}

function onWidthInchInput() {
  const inch = parseFloat(document.getElementById("calc-width-in")?.value);
  if (inch > 0) {
    document.getElementById("calc-width-mm").value = (inch * 25.4).toFixed(1);
    const pEl = document.getElementById("calc-width-preset");
    if (pEl) pEl.value = "";
    recalculatePrice(true);
  }
}

function onWidthMmInput() {
  const mm = parseFloat(document.getElementById("calc-width-mm")?.value);
  if (mm > 0) {
    document.getElementById("calc-width-in").value = (mm / 25.4).toFixed(2);
    const pEl = document.getElementById("calc-width-preset");
    if (pEl) pEl.value = "";
    recalculatePrice(true);
  }
}

function recalculatePrice(autoLookup) {
  if (!window.PRICING_DATA || !window.PRICING_DATA.parsedGrades) return;
  const pData = window.PRICING_DATA;
  const gradeIdx = parseInt(document.getElementById("calc-grade")?.value, 10) || 0;
  const gradeObj = pData.parsedGrades[gradeIdx] || pData.parsedGrades[0];
  const surfCode = document.getElementById("calc-surface")?.value || "UE";
  const roughCode = document.getElementById("calc-roughness")?.value || "35";
  const thickMm = parseFloat(document.getElementById("calc-thick-mm")?.value) || 1.50;
  const widthMm = parseFloat(document.getElementById("calc-width-mm")?.value) || 1219.2;