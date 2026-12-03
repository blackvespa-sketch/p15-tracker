// js/calc-batch.js - V5.2 多筆詢單批次試算模組（支援 Excel 檔案上傳 + 貼上表格自動換算與查表）

let batchResults = [];

const GAUGE_TO_MM = {
  "10": 3.416, "11": 3.038, "12": 2.657, "13": 2.278, "14": 1.897,
  "15": 1.709, "16": 1.519, "17": 1.367, "18": 1.214, "19": 1.062,
  "20": 0.912, "21": 0.836, "22": 0.759, "23": 0.683, "24": 0.607,
  "25": 0.531, "26": 0.455, "27": 0.417, "28": 0.378
};

function parseThicknessToMm(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return 0;
  // Check Gauge (e.g. "16G", "16 Ga", "16ga")
  const gaMatch = s.match(/^(\d{2})\s*(g|ga|gauge)\.?$/);
  if (gaMatch && GAUGE_TO_MM[gaMatch[1]]) return GAUGE_TO_MM[gaMatch[1]];
  // Remove inch symbol or unit
  const num = parseFloat(s.replace(/["'inchmm\s]/g, ""));
  if (isNaN(num) || num <= 0) return 0;
  // Heuristic: if < 0.25, treat as inches and multiply by 25.4
  return num < 0.25 ? +(num * 25.4).toFixed(3) : +num.toFixed(3);
}

function parseWidthToMm(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return 0;
  const hasInch = s.includes('"') || s.includes("in");
  const num = parseFloat(s.replace(/["'inchmm\s]/g, ""));
  if (isNaN(num) || num <= 0) return 0;
  // Heuristic: if < 100 or explicitly marked inch, convert inch -> mm
  return (hasInch || num < 100) ? +(num * 25.4).toFixed(1) : +num.toFixed(1);
}

function lookupPricingItem(gradeText, thickMm, widthMm, qtyMt, baseFob, freight) {
  const table = window.PRICING_DATA || null;
  let sizeExtra = 0;
  let gradeExtra = 0;
  let qtyDisc = 0;
  let matchedGradeName = gradeText || "CS Type B (一般商業級)";
  let status = "✅ 可產製";

  // 基礎接單能力檢核（美加冷軋一般能力範圍）
  if (thickMm < 0.35 || thickMm > 3.2) {
    status = "⚠️ 厚度超出常規 (0.35~3.2mm)";
  } else if (widthMm < 750 || widthMm > 1830) {
    status = "⚠️ 寬度超出常規 (750~1830mm)";
  } else if (widthMm > 1524 && thickMm < 0.7) {
    status = "⚠️ 超寬薄板須洽技術確認";
  }

  if (table) {
    // 1. 比對材質牌號附價
    if (Array.isArray(table.grades)) {
      const kw = String(gradeText || "").toUpperCase();
      const found = table.grades.find(g =>
        kw && (g.code.toUpperCase().includes(kw) || g.name.toUpperCase().includes(kw) || kw.includes(g.code.toUpperCase()))
      ) || table.grades[0];
      if (found) {
        matchedGradeName = `${found.code} (${found.name})`;
        gradeExtra = Number(found.extra || found.price || 0);
      }
    }
    // 2. 比對尺寸加價
    if (Array.isArray(table.sizeExtras)) {
      const sRow = table.sizeExtras.find(r =>
        thickMm >= r.minThick && thickMm <= r.maxThick && widthMm >= r.minWidth && widthMm <= r.maxWidth
      );
      if (sRow) sizeExtra = Number(sRow.extra || 0);
    }
    // 3. 比對大項次數量減價
    if (Array.isArray(table.qtyDiscounts)) {
      const qRow = table.qtyDiscounts.find(r => qtyMt >= r.minQty && qtyMt <= (r.maxQty || 999999));
      if (qRow) qtyDisc = Number(qRow.discount || 0);
    }
  } else {
    // 若 pricing.json 尚未載入的備援基本級距估算
    if (thickMm < 0.5) sizeExtra = 45;
    else if (thickMm < 0.7) sizeExtra = 25;
    else if (thickMm < 1.0) sizeExtra = 10;
    if (widthMm > 1524) sizeExtra += 15;
    if (qtyMt >= 500) qtyDisc = -10;
    else if (qtyMt >= 200) qtyDisc = -5;
  }

  const fob = baseFob + sizeExtra + gradeExtra + qtyDisc;
  const cfr = fob + freight;
  return {
    gradeInput: gradeText || "-",
    matchedGrade: matchedGradeName,
    thickMm,
    widthMm,
    qtyMt,
    status,
    sizeExtra,
    gradeExtra,
    qtyDisc,
    fob,
    cfr,
    totalCfrAmount: cfr * qtyMt
  };
}

function runBatchPricingFromText() {
  const raw = document.getElementById("batch-paste-input").value.trim();
  if (!raw) return alert("請先貼上詢單明細（或上傳 Excel 檔案）！");
  const baseFob = parseFloat(document.getElementById("batch-base-fob").value) || 0;
  const freight = parseFloat(document.getElementById("batch-freight").value) || 0;

  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const rows = [];

  lines.forEach(line => {
    // 支援 Tab (Excel 直接複製)、逗號、直線 | 分隔
    const cols = line.split(/[\t,|]+/).map(c => c.trim()).filter(c => c !== "");
    if (cols.length < 3) return;
    // 跳過標題列
    if (/thick|厚度|width|寬度|grade|材質/i.test(cols[0]) || /thick|厚度/i.test(cols[1])) return;

    let grade = "CS Type B";
    let thickRaw = "";
    let widthRaw = "";
    let qtyRaw = "100";

    if (cols.length >= 4) {
      [grade, thickRaw, widthRaw, qtyRaw] = cols;
    } else {
      [thickRaw, widthRaw, qtyRaw] = cols;
    }

    const thickMm = parseThicknessToMm(thickRaw);
    const widthMm = parseWidthToMm(widthRaw);
    const qtyMt = parseFloat(String(qtyRaw).replace(/[^0-9.]/g, "")) || 0;
    if (thickMm > 0 && widthMm > 0) {
      rows.push(lookupPricingItem(grade, thickMm, widthMm, qtyMt, baseFob, freight));
    }
  });

  if (!rows.length) {
    return alert("無法解析出有效的尺寸列，請確認每列包含「材質, 厚度, 寬度, 噸數」（例如：CS Type B, 0.0598, 48, 200）。");
  }
  batchResults = rows;
  renderBatchTable();
}

function handleBatchExcelUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (typeof XLSX === "undefined") {
    return alert("Excel 解析元件尚未載入完成，請稍候 2 秒再試，或直接從 Excel 複製儲存格貼入左側文字框。");
  }
  const reader = new FileReader();
  reader.onload = function(e) {
    const data = new Uint8Array(e.target.result);
    const wb = XLSX.read(data, { type: "array" });
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const jsonRows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
    const textLines = jsonRows
      .filter(r => Array.isArray(r) && r.length >= 3 && r.some(cell => cell !== null && cell !== ""))
      .map(r => r.slice(0, 4).join("\t"));
    document.getElementById("batch-paste-input").value = textLines.join("\n");
    runBatchPricingFromText();
  };
  reader.readAsArrayBuffer(file);
}

function renderBatchTable() {
  const tbody = document.getElementById("batchResultBody");
  const summaryEl = document.getElementById("batchSummaryBar");
  let totalTons = 0;
  let totalFobAmt = 0;
  let totalCfrAmt = 0;

  tbody.innerHTML = batchResults.map((r, idx) => {
    totalTons += r.qtyMt;
    totalFobAmt += r.fob * r.qtyMt;
    totalCfrAmt += r.cfr * r.qtyMt;
    const statusCls = r.status.startsWith("✅") ? "text-emerald-700 font-semibold" : "text-amber-700 font-bold";
    return `
      <tr class="hover:bg-slate-50">
        <td class="py-2 px-3 text-slate-400">${idx + 1}</td>
        <td class="py-2 px-3 font-bold">${r.matchedGrade}</td>
        <td class="py-2 px-3 text-right font-mono">${r.thickMm.toFixed(3)} mm</td>
        <td class="py-2 px-3 text-right font-mono">${r.widthMm.toFixed(1)} mm</td>
        <td class="py-2 px-3 text-right">${r.qtyMt.toLocaleString()}</td>
        <td class="py-2 px-3 text-xs ${statusCls}">${r.status}</td>
        <td class="py-2 px-3 text-right text-slate-600">+$${r.sizeExtra}</td>
        <td class="py-2 px-3 text-right text-slate-600">+$${r.gradeExtra}</td>
        <td class="py-2 px-3 text-right text-emerald-700">${r.qtyDisc}</td>
        <td class="py-2 px-3 text-right font-extrabold text-blue-950 bg-blue-50/50">$${r.fob.toFixed(0)}</td>
        <td class="py-2 px-3 text-right font-extrabold text-emerald-900 bg-emerald-50/50">$${r.cfr.toFixed(0)}</td>
      </tr>`;
  }).join("");

  const avgFob = totalTons > 0 ? (totalFobAmt / totalTons).toFixed(1) : 0;
  const avgCfr = totalTons > 0 ? (totalCfrAmt / totalTons).toFixed(1) : 0;
  summaryEl.innerText = `共 ${batchResults.length} 項次 ｜ 總數量：${totalTons.toLocaleString()} MT ｜ 加權平均 FOB：$${avgFob}/MT ｜ 加權平均 CFR：$${avgCfr}/MT ｜ 預估 CFR 總金額：$${Math.round(totalCfrAmt).toLocaleString()}`;
}

function exportBatchCsv() {
  if (!batchResults.length) return alert("尚無試算結果可匯出！");
  const headers = ["項次", "材質牌號", "厚度(mm)", "寬度(mm)", "數量(MT)", "產製檢核", "尺寸加價", "材質附價", "數量減價", "預估FOB(USD)", "預估CFR(USD)", "預估CFR總額"];
  const lines = [headers.join(",")].concat(
    batchResults.map((r, i) => [
      i + 1, `"${r.matchedGrade}"`, r.thickMm, r.widthMm, r.qtyMt, `"${r.status}"`,
      r.sizeExtra, r.gradeExtra, r.qtyDisc, r.fob, r.cfr, Math.round(r.totalCfrAmount)
    ].join(","))
  );
  const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `P15_批次詢單報價試算_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}
