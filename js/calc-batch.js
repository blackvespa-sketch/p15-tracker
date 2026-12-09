// js/calc-batch.js - 批次多筆試算 (A-3) V7.1 支援 115/4Q 全鋼種即時檢核

function getEuSizeExtra(thickMm, widthMm) {
  let sizeExtra = 0;
  if (thickMm < 0.45) sizeExtra = 55;
  else if (thickMm < 0.60) sizeExtra = 35;
  else if (thickMm < 0.80) sizeExtra = 20;
  else if (thickMm < 1.20) sizeExtra = 10;
  if (widthMm > 1524) sizeExtra += 15;
  return sizeExtra;
}

function runBatchPricingFromText() {
  const text = document.getElementById("batch-paste-input").value;
  const lines = text.split('\n').filter(l => l.trim().length > 0);

  const regionInputs = document.getElementsByName("batch-region");
  let region = "NA";
  for (let r of regionInputs) {
    if (r.checked) region = r.value;
  }

  const baseFob = parseFloat(document.getElementById("batch-base-fob").value) || 760;
  const freight = parseFloat(document.getElementById("batch-freight").value) || 110;
  const tbody = document.getElementById("batchResultBody");
  tbody.innerHTML = "";

  const pData = window.PRICING_DATA;
  const euData = window.EU_GRADES;
  let validCount = 0;
  let errCount = 0;

  lines.forEach((line, index) => {
    const parts = line.split(',').map(s => s.trim());
    if (parts.length < 4) return;
    const gradeRaw = parts[0];
    let thickMm = parseFloat(parts[1]);

    if (String(parts[1]).toUpperCase().includes('G')) {
      const gaMap = { "10G": 3.416, "12G": 2.657, "14G": 1.897, "16G": 1.519, "18G": 1.214, "20G": 0.912, "22G": 0.759, "24G": 0.607, "26G": 0.455, "28G": 0.378 };
      const key = String(parts[1]).toUpperCase().replace(/[^0-9G]/g, '');
      if (gaMap[key]) thickMm = gaMap[key];
    } else if (thickMm < 0.2) {
      thickMm = thickMm * 25.4;
    }

    let widthMm = parseFloat(parts[2]);
    if (widthMm < 100) widthMm = widthMm * 25.4;

    const qty = parseFloat(parts[3]);
    let sizeExtra = 0, gradeExtra = 0, qtyDisc = 0;
    let matchedGrade = null;

    if (region === "EU") {
      if (typeof window.lookupD2SizeExtra === "function") {
        sizeExtra = window.lookupD2SizeExtra(thickMm, widthMm, false).extra;
      } else {
        sizeExtra = getEuSizeExtra(thickMm, widthMm);
      }
      const euCatalog = window.D2_EU_PRICING?.grades || pData?.parsedGrades || euData || [];
      matchedGrade = euCatalog.find(g => g.name.toUpperCase().includes(gradeRaw.toUpperCase()) || g.code.toUpperCase().includes(gradeRaw.toUpperCase()));
      gradeExtra = matchedGrade ? Number(matchedGrade.UE || 0) : 0;
      const minLot = matchedGrade?.highCarbon ? 10 : 15;
      qtyDisc = qty < minLot ? 10 : 0;
    } else {
      if (pData) {
        matchedGrade = (pData.parsedGrades || []).find(g => g.name.toUpperCase().includes(gradeRaw.toUpperCase()) || g.code.toUpperCase().includes(gradeRaw.toUpperCase()));
        if (matchedGrade) {
          gradeExtra = Number(matchedGrade.UE || 0);
          const isHighCarbon = matchedGrade.cat === "S45CM" || matchedGrade.cat === "S50CM" || matchedGrade.cat === "S60CM";
          const sizeTiers = isHighCarbon && pData.sizeHighCarbon ? pData.sizeHighCarbon : (pData.sizeGeneral || []);
          const sizeMatch = sizeTiers.find(r => thickMm >= r.minT && thickMm < r.maxT);
          sizeExtra = sizeMatch ? Number(sizeMatch.extra || 0) : 0;
          if (widthMm > 1524) sizeExtra += 15;
        }
        const qtyMatch = (pData.qtyDiscount || []).find(r => (r.minQty === 0 && qty < 250) || (r.minQty === 250 && qty >= 250 && qty <= 1000) || (r.minQty === 1001 && qty > 1000));
        qtyDisc = qtyMatch ? Number(qtyMatch.discount || 0) : 0;
      }
    }

    let checkBadge = "✅ 已檢核";
    let checkColor = "text-emerald-700 font-semibold";
    let checkDetail = "";
    if (typeof window.evaluateCrSpec115Q4 === "function") {
      const checkRes = window.evaluateCrSpec115Q4(
        thickMm,
        widthMm,
        matchedGrade?.code || gradeRaw,
        matchedGrade?.name || gradeRaw,
        matchedGrade?.cat || "",
        "UE",
        null
      );
      checkBadge = checkRes.shortBadge;
      checkDetail = checkRes.messages.join("\n").replace(/<[^>]*>/g, "");
      if (checkRes.status === "err") {
        checkColor = "text-rose-700 font-bold";
        errCount++;
      } else if (checkRes.status === "warn") {
        checkColor = "text-amber-700 font-semibold";
        validCount++;
      } else {
        validCount++;
      }
    }

    const fob = baseFob + sizeExtra + gradeExtra + qtyDisc;
    const cfr = fob + freight;

    tbody.innerHTML += `
      <tr class="${checkBadge.startsWith('❌') ? 'bg-rose-50/60' : ''}">
        <td class="py-2.5 px-3 border-b border-slate-100">${index + 1}</td>
        <td class="py-2.5 px-3 border-b border-slate-100 font-semibold">${gradeRaw}</td>
        <td class="py-2.5 px-3 border-b border-slate-100 text-right">${thickMm.toFixed(3)}</td>
        <td class="py-2.5 px-3 border-b border-slate-100 text-right">${widthMm.toFixed(1)}</td>
        <td class="py-2.5 px-3 border-b border-slate-100 text-right">${qty}</td>
        <td class="py-2.5 px-3 border-b border-slate-100 text-xs ${checkColor}" title="${checkDetail}">${checkBadge}</td>
        <td class="py-2.5 px-3 border-b border-slate-100 text-right">+$${sizeExtra}</td>
        <td class="py-2.5 px-3 border-b border-slate-100 text-right">+$${gradeExtra}</td>
        <td class="py-2.5 px-3 border-b border-slate-100 text-right">${qtyDisc >= 0 ? '+$' + qtyDisc : '-$' + Math.abs(qtyDisc)}</td>
        <td class="py-2.5 px-3 border-b border-slate-100 text-right font-bold bg-blue-50 text-blue-900">$${fob.toFixed(0)}</td>
        <td class="py-2.5 px-3 border-b border-slate-100 text-right font-bold bg-emerald-50 text-emerald-900">$${cfr.toFixed(0)}</td>
      </tr>
    `;
  });

  document.getElementById("batchSummaryBar").innerText = `✅ 批次換算完成 (${region} 模組)：共 ${lines.length} 筆（可製 ${validCount} 筆｜超規 ${errCount} 筆，滑鼠移至檢核欄位可看詳細原因）。`;
}
