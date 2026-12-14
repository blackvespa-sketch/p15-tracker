function calcEUDDP() {
  const fobUsd = parseFloat(document.getElementById("ddp-fob-usd")?.value) || 0;
  const freightUsd = parseFloat(document.getElementById("ddp-freight-usd")?.value) || 80;
  const fx = parseFloat(document.getElementById("ddp-fx")?.value) || 1.05;
  const marginUsd = parseFloat(document.getElementById("ddp-lugano-margin")?.value) || 5;
  const adPct = parseFloat(document.getElementById("ddp-ad-pct")?.value) || 0;
  const cbam = parseFloat(document.getElementById("ddp-cbam")?.value) || 0;
  const port = parseFloat(document.getElementById("ddp-port")?.value) || 0;
  const clearance = parseFloat(document.getElementById("ddp-clearance")?.value) || 0;
  const inland = parseFloat(document.getElementById("ddp-inland")?.value) || 0;
  const cifUsd = fobUsd + freightUsd + marginUsd;
  const cifEur = cifUsd / fx;
  const adCost = cifEur * (adPct / 100);
  const finalDdp = cifEur + adCost + cbam + port + clearance + inland;
  if (document.getElementById("ddp-cif-usd-res")) document.getElementById("ddp-cif-usd-res").innerText = `$${cifUsd.toFixed(2)}`;
  if (document.getElementById("res-cif")) document.getElementById("res-cif").innerText = `€${cifEur.toFixed(2)}`;
  if (document.getElementById("res-ad")) document.getElementById("res-ad").innerText = `€${adCost.toFixed(2)}`;
  if (document.getElementById("res-cbam-fwd")) document.getElementById("res-cbam-fwd").innerText = `€${cbam.toFixed(2)}`;
  if (document.getElementById("res-port-fwd")) document.getElementById("res-port-fwd").innerText = `€${(port + clearance).toFixed(2)}`;
  if (document.getElementById("res-inland-fwd")) document.getElementById("res-inland-fwd").innerText = `€${inland.toFixed(2)}`;
  if (document.getElementById("res-ddp")) document.getElementById("res-ddp").innerText = `€${finalDdp.toFixed(2)}`;
}
function applyLocalMillToTarget() {
  document.getElementById("ddp-target-ddp").value = (parseFloat(document.getElementById("ddp-local-mill-price").value) || 0) - (parseFloat(document.getElementById("ddp-import-discount").value) || 0);
  calcEUReverse();
}
function calcEUReverse() {
  const targetDdp = parseFloat(document.getElementById("ddp-target-ddp")?.value) || 0;
  const freightUsd = parseFloat(document.getElementById("ddp-freight-usd")?.value) || 80;
  const marginUsd = parseFloat(document.getElementById("ddp-lugano-margin")?.value) || 5;
  const fx = parseFloat(document.getElementById("ddp-fx")?.value) || 1.05;
  const adPct = parseFloat(document.getElementById("ddp-ad-pct")?.value) || 0;
  const cbam = parseFloat(document.getElementById("ddp-cbam")?.value) || 0;
  const port = parseFloat(document.getElementById("ddp-port")?.value) || 0;
  const clearance = parseFloat(document.getElementById("ddp-clearance")?.value) || 0;
  const inland = parseFloat(document.getElementById("ddp-inland")?.value) || 0;
  const nonCifCosts = cbam + port + clearance + inland;
  const targetCifEur = (targetDdp - nonCifCosts) / (1 + adPct / 100);
  const targetCifUsd = targetCifEur * fx;
  const targetFobUsd = targetCifUsd - freightUsd - marginUsd;
  if (document.getElementById("rev-non-cif-costs")) document.getElementById("rev-non-cif-costs").innerText = `- €${nonCifCosts.toFixed(2)}`;
  if (document.getElementById("rev-cif-eur")) document.getElementById("rev-cif-eur").innerText = `€${targetCifEur.toFixed(2)}`;
  if (document.getElementById("rev-cif-usd")) document.getElementById("rev-cif-usd").innerText = `$${targetCifUsd.toFixed(2)}`;
  if (document.getElementById("rev-freight-margin")) document.getElementById("rev-freight-margin").innerText = `- $${(freightUsd + marginUsd).toFixed(2)}`;
  if (document.getElementById("rev-fob-usd")) document.getElementById("rev-fob-usd").innerText = `$${Math.max(0, targetFobUsd).toFixed(2)}`;
}
window.calcEUDDP = calcEUDDP;
window.applyLocalMillToTarget = applyLocalMillToTarget;
window.calcEUReverse = calcEUReverse;

// js/calc-batch.js - A-3 多筆詢單批次試算器（支援拖曳上傳 Excel / CSV、智慧欄位辨識、美規 Gauge/Inch 換算、D-4/D-2 真實附價與 115/4Q 產製檢核）

const BATCH_GAUGE_TO_MM = {
  "7G": 4.554, "8G": 4.176, "9G": 3.797, "10G": 3.416, "11G": 3.038, "12G": 2.657,
  "13G": 2.278, "14G": 1.897, "15G": 1.709, "16G": 1.519, "17G": 1.367, "18G": 1.214,
  "19G": 1.062, "20G": 0.912, "21G": 0.836, "22G": 0.759, "23G": 0.683, "24G": 0.607,
  "25G": 0.531, "26G": 0.455, "27G": 0.417, "28G": 0.378, "29G": 0.343, "30G": 0.305
};

function parseBatchThicknessToMm(raw) {
  const s = String(raw || "").trim().toUpperCase();
  if (!s) return { mm: 0, note: "" };
  const gaMatch = s.match(/^(\d{1,2})\s*(?:GA\.?|G)$/);
  if (gaMatch) {
    const key = `${gaMatch[1]}G`;
    const mm = BATCH_GAUGE_TO_MM[key] || 0;
    return { mm, note: `${key}→${mm.toFixed(3)}mm` };
  }
  const hasInchMark = s.includes('"') || s.includes("IN");
  const num = parseFloat(s.replace(/[^0-9.]/g, ""));
  if (!num || isNaN(num)) return { mm: 0, note: "" };
  if (hasInchMark || num < 0.20) {
    const mm = num * 25.4;
    return { mm, note: `${num}"→${mm.toFixed(3)}mm` };
  }
  return { mm: num, note: "" };
}

function parseBatchWidthToMm(raw) {
  const s = String(raw || "").trim().toUpperCase();
  if (!s) return { mm: 0, note: "" };
  const hasInchMark = s.includes('"') || s.includes("IN");
  const num = parseFloat(s.replace(/[^0-9.]/g, ""));
  if (!num || isNaN(num)) return { mm: 0, note: "" };
  if (hasInchMark || num < 100) {
    const mm = num * 25.4;
    return { mm, note: `${num}"→${mm.toFixed(1)}mm` };
  }
  return { mm: num, note: "" };
}

function matchBatchGrade(rawGrade, isEu) {
  const q = String(rawGrade || "").trim().toUpperCase();
  if (isEu && window.D2_EU_PRICING?.grades) {
    const list = window.D2_EU_PRICING.grades;
    return (
      list.find(g => g.code.toUpperCase() === q || g.name.toUpperCase().includes(q)) ||
      (q.includes("DC06") ? list.find(g => g.code === "DC06") : null) ||
      (q.includes("DC05") ? list.find(g => g.code === "DC05") : null) ||
      (q.includes("DC04") || q.includes("DDQ") ? list.find(g => g.code === "DC04") : null) ||
      (q.includes("DC03") || q.includes("DQ") ? list.find(g => g.code === "DC03") : null) ||
      (q.includes("SL330") ? list.find(g => g.code === "SL330Y") : null) ||
      list[0]
    );
  }
  const naList = window.PRICING_DATA?.parsedGrades || [];
  if (naList.length > 0) {
    return (
      naList.find(g => g.code.toUpperCase() === q || g.name.toUpperCase().includes(q)) ||
      (q.includes("EDDS") ? naList.find(g => g.code === "ASTM_EDDS") : null) ||
      (q.includes("DDS") || q.includes("DDQ") ? naList.find(g => g.code === "ASTM_DDS") : null) ||
      (q.includes("DS") || q.includes("DQ") ? naList.find(g => g.code === "ASTM_DS") : null) ||
      (q.includes("SL330") ? naList.find(g => g.code === "SL330Y") : null) ||
      (q.includes("SL250") ? naList.find(g => g.code === "SL250Y") : null) ||
      (q.includes("SL380") ? naList.find(g => g.code === "SL380Y") : null) ||
      (q.includes("HSLAS") && q.includes("50") ? naList.find(g => g.code === "HSLAS50") : null) ||
      (q.includes("SPCC") ? naList.find(g => g.code === "SPCC_CQ1") : null) ||
      (q.includes("DC04") ? naList.find(g => g.code === "DC04") : null) ||
      (q.includes("DC01") ? naList.find(g => g.code === "DC01") : null) ||
      naList.find(g => g.code === "ASTM_CS") ||
      naList[0]
    );
  }
  return { code: "ASTM_CS", name: rawGrade || "ASTM A1008 CS", cat: "CQ", UE: 0, GP: 10 };
}

function computeBatchExtraItems(extraNote, isEu) {
  const s = String(extraNote || "").toUpperCase();
  let extra = 0;
  const tags = [];
  if (s.includes("CUT") || s.includes("切邊")) {
    extra += isEu ? 0 : 5;
    if (!isEu) tags.push("Cut Edge+$5");
  }
  if (s.includes("R20") || s.includes("CODE 20")) {
    extra += 8;
    tags.push("R20+$8");
  } else if (s.includes("R25") || s.includes("CODE 25")) {
    extra += isEu ? 4 : 5;
    tags.push(isEu ? "R25+$4" : "R25+$5");
  } else if (s.includes("R29") || s.includes("CODE 29")) {
    extra += isEu ? 6 : 3;
    tags.push(isEu ? "R29+$6" : "R29+$3");
  }
  if (s.includes("1/4") || s.includes("JIS")) {
    extra += isEu ? 7 : 15;
    tags.push(isEu ? "1/4JIS+$7" : "1/4JIS+$15");
  }
  if (s.includes("ASCF")) {
    extra += isEu ? -30 : 10;
    tags.push(isEu ? "ASCF-$30" : "ASCF+$10");
  }
  if (s.includes("FULL HARD") || s.includes("ID")) {
    extra += -15;
    tags.push("ID-$15");
  }
  return { extra, tags };
}

function runBatchPricingFromText() {
  const rawText = document.getElementById("batch-paste-input")?.value || "";
  const lines = rawText.split("\n").map(l => l.trim()).filter(Boolean);
  const market = document.querySelector('input[name="batch-region"]:checked')?.value || "NA";
  const isEu = market === "EU";
  const baseFob = parseFloat(document.getElementById("batch-base-fob")?.value) || 760;
  const freight = parseFloat(document.getElementById("batch-freight")?.value) || (isEu ? 80 : 110);

  const tbody = document.getElementById("batchResultBody");
  const summaryBar = document.getElementById("batchSummaryBar");
  if (!tbody) return;

  if (lines.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" class="p-6 text-center text-xs text-slate-400">請貼上多列規格或拖曳上傳 Excel / CSV 檔案</td></tr>`;
    if (summaryBar) summaryBar.innerText = "請在左側貼上詢單明細或上傳 Excel 檔案";
    return;
  }

  let validCount = 0;
  let okSpecCount = 0;
  let totalTons = 0;
  let totalFobAmount = 0;
  let totalCfrAmount = 0;
  const renderedRows = [];

  lines.forEach((line, idx) => {
    const parts = line.includes("\t") ? line.split("\t").map(s => s.trim()) : line.split(",").map(s => s.trim());
    if (parts.length < 4) return;

    const rawGrade = parts[0];
    const thickInfo = parseBatchThicknessToMm(parts[1]);
    const widthInfo = parseBatchWidthToMm(parts[2]);
    const qty = parseFloat(String(parts[3] || "").replace(/[^0-9.]/g, "")) || 0;
    const surfRaw = (parts[4] || "UE").toUpperCase();
    const surfCode = surfRaw.includes("GE") ? "GE" : (surfRaw.includes("GP") ? "GP" : "UE");
    const extraNote = parts.slice(5).join(" ");

    if (!thickInfo.mm || !widthInfo.mm) return;

    validCount += 1;
    const gradeObj = matchBatchGrade(rawGrade, isEu);
    const roughCode = extraNote.toUpperCase().includes("R20") ? "20" : (extraNote.toUpperCase().includes("R25") ? "25" : "35");

    // 115/4Q 產製可行性檢核
    const checkRes = typeof window.evaluateCrSpec115Q4 === "function"
      ? window.evaluateCrSpec115Q4(thickInfo.mm, widthInfo.mm, gradeObj.code, gradeObj.name, gradeObj.cat, surfCode, roughCode)
      : { status: "ok", shortBadge: "✅ 可製" };
    if (checkRes.status === "ok") okSpecCount += 1;

    // 計算尺寸、材質、量折與製程附價
    let sizeExtra = 0;
    let gradeExtra = 0;
    let qtyAdj = 0;
    const procInfo = computeBatchExtraItems(extraNote, isEu);

    if (isEu && typeof window.lookupD2SizeExtra === "function") {
      const sz = window.lookupD2SizeExtra(thickInfo.mm, widthInfo.mm, extraNote.toUpperCase().includes("ASCF"));
      sizeExtra = Number(sz.extra || 0);
      gradeExtra = surfCode === "GE" ? Number(gradeObj.UE || 0) + 30 : (surfCode === "GP" ? Number(gradeObj.GP || 0) : Number(gradeObj.UE || 0));
      qtyAdj = qty > 0 && qty < 15 ? 10 : 0;
    } else {
      const pData = window.PRICING_DATA || window.__EMBEDDED_PRICING__ || {};
      const isHC = ["S45CM", "S50CM", "S60CM"].includes(gradeObj.cat);
      const tiers = isHC && pData.sizeHighCarbon ? pData.sizeHighCarbon : (pData.sizeGeneral || []);
      const hit = tiers.find(r => thickInfo.mm >= r.minT && thickInfo.mm < r.maxT) || { extra: 0 };
      sizeExtra = Number(hit.extra || 0) + (widthInfo.mm > 1524 ? 15 : 0);
      gradeExtra = Number(surfCode === "GP" || surfCode === "GE" ? gradeObj.GP : gradeObj.UE);
      const qDiscs = pData.qtyDiscount || [];
      const qHit = qDiscs.find(r =>
        (r.minQty === 0 && qty < 250) ||
        (r.minQty === 250 && qty >= 250 && qty <= 1000) ||
        (r.minQty === 1001 && qty > 1000)
      ) || { discount: 0 };
      qtyAdj = Number(qHit.discount || 0);
    }

    const totalExtra = sizeExtra + gradeExtra + qtyAdj + procInfo.extra;
    const fob = baseFob + totalExtra;
    const cfr = fob + freight;

    totalTons += qty;
    totalFobAmount += fob * qty;
    totalCfrAmount += cfr * qty;

    const badgeCls = checkRes.status === "ok"
      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
      : (checkRes.status === "warn" ? "bg-amber-100 text-amber-800 border-amber-200" : "bg-rose-100 text-rose-800 border-rose-200");

    renderedRows.push(`
      <tr class="hover:bg-slate-50">
        <td class="py-2 px-3 font-mono text-slate-500">${validCount}</td>
        <td class="py-2 px-3">
          <div class="font-bold text-slate-900">${gradeObj.name}</div>
          <div class="text-[10px] text-slate-500">原輸入：${rawGrade}｜${surfCode}${procInfo.tags.length ? "｜" + procInfo.tags.join(", ") : ""}</div>
        </td>
        <td class="py-2 px-3 text-right font-mono">
          <div class="font-semibold">${thickInfo.mm.toFixed(3)}</div>
          ${thickInfo.note ? `<div class="text-[10px] text-blue-700">${thickInfo.note}</div>` : ""}
        </td>
        <td class="py-2 px-3 text-right font-mono">
          <div class="font-semibold">${widthInfo.mm.toFixed(1)}</div>
          ${widthInfo.note ? `<div class="text-[10px] text-blue-700">${widthInfo.note}</div>` : ""}
        </td>
        <td class="py-2 px-3 text-right font-mono font-bold">${qty.toLocaleString()}</td>
        <td class="py-2 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded border text-[11px] font-bold ${badgeCls}">${checkRes.shortBadge}</span></td>
        <td class="py-2 px-3 text-right font-mono">${sizeExtra >= 0 ? "+$" + sizeExtra : "-$" + Math.abs(sizeExtra)}</td>
        <td class="py-2 px-3 text-right font-mono">${gradeExtra >= 0 ? "+$" + gradeExtra : "-$" + Math.abs(gradeExtra)}</td>
        <td class="py-2 px-3 text-right font-mono ${qtyAdj < 0 ? "text-emerald-700 font-bold" : ""}">${qtyAdj >= 0 ? "+$" + qtyAdj : "-$" + Math.abs(qtyAdj)}</td>
        <td class="py-2 px-3 text-right font-mono font-extrabold bg-blue-50/70 text-blue-950">$${fob.toFixed(0)}</td>
        <td class="py-2 px-3 text-right font-mono font-extrabold bg-emerald-50/70 text-emerald-900">$${cfr.toFixed(0)}</td>
      </tr>
    `);
  });

  tbody.innerHTML = renderedRows.join("") || `<tr><td colspan="11" class="p-6 text-center text-xs text-rose-600">無法解析有效數字，請確認格式為「材質, 厚度, 寬度, 數量」。</td></tr>`;

  if (summaryBar && validCount > 0) {
    const avgFob = totalTons > 0 ? Math.round(totalFobAmount / totalTons) : 0;
    const avgCfr = totalTons > 0 ? Math.round(totalCfrAmount / totalTons) : 0;
    summaryBar.innerHTML = `✅ 共試算 <b>${validCount}</b> 筆（<span class="text-emerald-700">${okSpecCount} 筆可製</span> / <span class="text-rose-700">${validCount - okSpecCount} 筆需確認</span>）｜總噸數：<b>${totalTons.toLocaleString()} MT</b>｜加權均價 FOB <b>$${avgFob}</b> / CFR <b>$${avgCfr}</b>｜預估 CFR 總額：<b>$${Math.round(totalCfrAmount).toLocaleString()}</b>`;
  }
}

function handleBatchDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("batchExcelDropZone")?.classList.add("border-blue-700", "bg-blue-100");
}

function handleBatchDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("batchExcelDropZone")?.classList.remove("border-blue-700", "bg-blue-100");
}

function handleBatchDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("batchExcelDropZone")?.classList.remove("border-blue-700", "bg-blue-100");
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    processBatchSpreadsheetFile(files[0]);
  }
}

function handleBatchExcelUpload(event) {
  const file = event.target?.files?.[0];
  if (file) processBatchSpreadsheetFile(file);
  if (event.target) event.target.value = "";
}

function processBatchSpreadsheetFile(file) {
  const statusEl = document.getElementById("batchUploadStatus");
  if (statusEl) statusEl.innerText = `⏳ 正在解析「${file.name}」...`;

  if (typeof XLSX === "undefined") {
    alert("Excel 解析元件 (SheetJS) 尚未載入完成，請重新整理後再試。");
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const wb = XLSX.read(e.target.result, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

      // 智慧偵測標題列索引（支援中英文欄位名稱，若無標題列則預設 0,1,2,3,4,5）
      let headerRowIdx = -1;
      let colMap = { grade: 0, thick: 1, width: 2, qty: 3, surf: 4, note: 5 };

      for (let r = 0; r < Math.min(10, rows.length); r++) {
        const row = rows[r].map(c => String(c || "").trim().toLowerCase());
        const gIdx = row.findIndex(c => ["材質", "牌號", "grade", "spec", "steel", "鋼種"].some(k => c.includes(k)));
        const tIdx = row.findIndex(c => ["厚度", "thick", "gauge", "t(mm)", "t(in)"].some(k => c.includes(k)));
        const wIdx = row.findIndex(c => ["寬度", "width", "w(mm)", "w(in)"].some(k => c.includes(k)));
        const qIdx = row.findIndex(c => ["數量", "噸數", "重量", "qty", "quantity", "mt", "weight", "ton"].some(k => c.includes(k)));
        if (gIdx !== -1 && (tIdx !== -1 || wIdx !== -1)) {
          headerRowIdx = r;
          colMap.grade = gIdx;
          if (tIdx !== -1) colMap.thick = tIdx;
          if (wIdx !== -1) colMap.width = wIdx;
          if (qIdx !== -1) colMap.qty = qIdx;
          const sIdx = row.findIndex(c => ["表面", "等級", "surface", "finish"].some(k => c.includes(k)));
          const nIdx = row.findIndex(c => ["加工", "備註", "note", "remark", "process", "edge"].some(k => c.includes(k)));
          if (sIdx !== -1) colMap.surf = sIdx;
          if (nIdx !== -1) colMap.note = nIdx;
          break;
        }
      }

      const startRow = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;
      const parsedLines = [];

      for (let r = startRow; r < rows.length; r++) {
        const row = rows[r] || [];
        const gVal = String(row[colMap.grade] ?? "").trim();
        const tVal = String(row[colMap.thick] ?? "").trim();
        const wVal = String(row[colMap.width] ?? "").trim();
        const qVal = String(row[colMap.qty] ?? "").trim();
        if (!gVal || !tVal || !wVal) continue;
        if (["小計", "合計", "total", "subtotal"].some(k => gVal.toLowerCase().includes(k))) continue;
        const tParsed = parseBatchThicknessToMm(tVal);
        const wParsed = parseBatchWidthToMm(wVal);
        if (!tParsed.mm || !wParsed.mm) continue;

        const sVal = String(row[colMap.surf] ?? "UE").trim() || "UE";
        const nVal = String(row[colMap.note] ?? "").trim();
        parsedLines.push([gVal, tVal, wVal, qVal || "100", sVal, nVal].filter((v, i) => i < 4 || v).join(", "));
      }

      if (parsedLines.length === 0) {
        if (statusEl) statusEl.innerText = "⚠️ 未偵測到有效詢單列（需含材質、厚度、寬度、數量）";
        alert("⚠️ 未在 Excel 中偵測到有效規格列，建議下載標準範本比對欄位順序（材質, 厚度, 寬度, 數量, 表面, 加工備註）。");
        return;
      }

      document.getElementById("batch-paste-input").value = parsedLines.join("\n");
      runBatchPricingFromText();
      if (statusEl) statusEl.innerText = `✅ 已從「${file.name}」匯入 ${parsedLines.length} 筆規格並完成試算！`;
    } catch (err) {
      if (statusEl) statusEl.innerText = "❌ 解析失敗：" + err.message;
      alert("❌ 讀取 Excel 失敗：" + err.message);
    }
  };
  reader.readAsArrayBuffer(file);
}

function downloadBatchTemplateXlsx() {
  if (typeof XLSX === "undefined") {
    alert("Excel 元件尚未載入，請稍候再試。");
    return;
  }
  const sampleRows = [
    ["材質牌號 (Grade)", "厚度 (Thickness)", "寬度 (Width)", "數量 (MT)", "檢驗等級 (UE/GP/GE)", "加工/特殊要求 (Cut Edge/R20/1/4 JIS)"],
    ["CS Type B", "0.0323\"", "44\"", 300, "UE", "Cut Edge"],
    ["CS Type B", "18G", "48\"", 250, "UE", ""],
    ["DS Type B", "0.0209\"", "44\"", 180, "UE", "R20"],
    ["DDS", 0.90, 1219.2, 500, "GP", "1/4 JIS"]
  ];
  const ws = XLSX.utils.aoa_to_sheet(sampleRows);
  ws["!cols"] = [{ wch: 20 }, { wch: 18 }, { wch: 16 }, { wch: 14 }, { wch: 22 }, { wch: 34 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "P15詢單批次試算範本");
  XLSX.writeFile(wb, "P15_Batch_Inquiry_Template.xlsx");
}

function exportBatchCsv() {
  const rows = Array.from(document.querySelectorAll("#batchResultBody tr")).map(tr =>
    Array.from(tr.children).map(td => `"${td.innerText.replace(/\n/g, " ").replace(/"/g, '""')}"`).join(",")
  );
  if (!rows.length || rows[0].includes("請貼上")) return alert("尚無試算結果可匯出");
  const csv = "\uFEFF#,材質牌號,厚度(mm),寬度(mm),數量(MT),產製檢核,尺寸加價,材質加價,量折,FOB(USD),CFR(USD)\n" + rows.join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  a.download = `P15_Batch_Quote_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

window.runBatchPricingFromText = runBatchPricingFromText;
window.handleBatchDragOver = handleBatchDragOver;
window.handleBatchDragLeave = handleBatchDragLeave;
window.handleBatchDrop = handleBatchDrop;
window.handleBatchExcelUpload = handleBatchExcelUpload;
window.downloadBatchTemplateXlsx = downloadBatchTemplateXlsx;
window.exportBatchCsv = exportBatchCsv