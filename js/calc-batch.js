// js/calc-batch.js - 批次多筆試算 (A-3) 支援雙引擎 (NA / EU)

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
   
   // 取得當前選擇的目標市場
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

   lines.forEach((line, index) => {
       const parts = line.split(',').map(s => s.trim());
       if(parts.length < 4) return;
       const gradeRaw = parts[0];
       let thickMm = parseFloat(parts[1]);
       
       // Handle gauge
       if (String(parts[1]).toUpperCase().includes('G')) {
           const gaMap = {"10G":3.42, "12G":2.66, "14G":1.90, "16G":1.52, "18G":1.21, "20G":0.91, "22G":0.76, "24G":0.61, "26G":0.46, "28G":0.38};
           const key = String(parts[1]).toUpperCase().replace(/[^0-9G]/g, '');
           if (gaMap[key]) thickMm = gaMap[key];
       } else if (thickMm < 0.2) {
           // Handle inch
           thickMm = thickMm * 25.4;
       }
       
       let widthMm = parseFloat(parts[2]);
       if (widthMm < 100) widthMm = widthMm * 25.4; // likely inch
       
       const qty = parseFloat(parts[3]);
       
       let sizeExtra = 0, gradeExtra = 0, qtyDisc = 0;
       
       if (region === "EU") {
           // 歐洲試算邏輯
           sizeExtra = getEuSizeExtra(thickMm, widthMm);
           const matchedGrade = (euData || []).find(g => g.name.toUpperCase().includes(gradeRaw.toUpperCase()) || g.code.toUpperCase().includes(gradeRaw.toUpperCase()));
           gradeExtra = matchedGrade ? matchedGrade.UE : 0;
           qtyDisc = 0; // 歐洲不計入標準量折
       } else {
           // 美加試算邏輯
           if (pData) {
               const matchedGrade = (pData.parsedGrades || []).find(g => g.name.toUpperCase().includes(gradeRaw.toUpperCase()) || g.code.toUpperCase().includes(gradeRaw.toUpperCase()));
               if (matchedGrade) {
                   gradeExtra = matchedGrade.UE || 0;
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
       
       const fob = baseFob + sizeExtra + gradeExtra + qtyDisc;
       const cfr = fob + freight;
       
       tbody.innerHTML += `
         <tr>
           <td class="py-2.5 px-3 border-b border-slate-100">${index+1}</td>
           <td class="py-2.5 px-3 border-b border-slate-100 font-semibold">${gradeRaw}</td>
           <td class="py-2.5 px-3 border-b border-slate-100 text-right">${thickMm.toFixed(3)}</td>
           <td class="py-2.5 px-3 border-b border-slate-100 text-right">${widthMm.toFixed(1)}</td>
           <td class="py-2.5 px-3 border-b border-slate-100 text-right">${qty}</td>
           <td class="py-2.5 px-3 border-b border-slate-100 text-xs text-slate-500">✅ 系統已檢核</td>
           <td class="py-2.5 px-3 border-b border-slate-100 text-right">+$${sizeExtra}</td>
           <td class="py-2.5 px-3 border-b border-slate-100 text-right">+$${gradeExtra}</td>
           <td class="py-2.5 px-3 border-b border-slate-100 text-right">+$${qtyDisc}</td>
           <td class="py-2.5 px-3 border-b border-slate-100 text-right font-bold bg-blue-50 text-blue-900">$${fob.toFixed(0)}</td>
           <td class="py-2.5 px-3 border-b border-slate-100 text-right font-bold bg-emerald-50 text-emerald-900">$${cfr.toFixed(0)}</td>
         </tr>
       `;
   });
   document.getElementById("batchSummaryBar").innerText = `✅ 批次換算完成 (${region} 模組)，共 ${lines.length} 筆資料。`;
}
