const QUEUE_KEY = 'saakshin_pending_inspections_v2';
const CACHE_KEY = 'saakshin_cached_plots_v2';

export function getQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function saveQueue(q) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
}

export function getCachedPlots() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function saveCachedPlots(plots) {
  localStorage.setItem(CACHE_KEY, JSON.stringify(plots));
}

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dphi = toRad(lat2 - lat1);
  const dl = toRad(lon2 - lon1);
  const a =
    Math.sin(dphi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isChemicalSpray(spray) {
  const s = (spray || '').toLowerCase();
  const organic = ['neem', 'bio', 'organic', 'none', 'water', 'no chemical', 'no spray'].some((t) =>
    s.includes(t)
  );
  const chem = [
    'sulfur',
    'sulphur',
    'imidacloprid',
    'mancozeb',
    'carbendazim',
    'chlorpyrifos',
    'copper',
    'fungicide',
    'pesticide',
    'spray',
  ].some((t) => s.includes(t));
  return !organic && chem;
}

export function classifyMrlLocal(spray, days) {
  const chem = isChemicalSpray(spray);
  if (chem && days <= 14) {
    return {
      risk: 'High',
      reason: `Chemical spray (${spray}) within ${days}d of harvest (<=14d PHI limit).`,
    };
  }
  if (chem && days <= 21) {
    return {
      risk: 'Medium',
      reason: `Chemical spray (${spray}) with ${days}d buffer (15-21d review window).`,
    };
  }
  return {
    risk: 'Low',
    reason: `Compliant pre-harvest window (${days}d) for ${spray || 'observation'}.`,
  };
}

export function computeSafeExportDateLocal(spray, days) {
  const reqPhi = isChemicalSpray(spray) ? 15 : 0;
  const delayDays = Math.max(0, reqPhi - days);
  const dt = new Date();
  dt.setDate(dt.getDate() + days + delayDays);
  const safeDate = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return { safeDate, delayDays };
}

export function buildAdvisoryLocal(plotId, spray, days, safeDate, delayDays, language) {
  const lang = (language || 'English').toLowerCase();
  if (lang === 'marathi') {
    return delayDays > 0
      ? `Saakshin सल्ला (${plotId}): ${spray} फवारणी करा. EU MRL तपासणीसाठी काढणी ${delayDays} दिवस पुढे ढकला. सुरक्षित निर्यात तारीख: ${safeDate}.`
      : `Saakshin सल्ला (${plotId}): ${spray} वापरू शकता. ${days} दिवसांत (${safeDate}) काढणी सुरक्षित आहे.`;
  }
  if (lang === 'tamil') {
    return delayDays > 0
      ? `Saakshin ஆலோசனை (${plotId}): ${spray} தெளிக்கவும். EU MRL பாதுகாப்பிற்கு அறுவடையை ${delayDays} நாட்கள் தள்ளி வைக்கவும். பாதுகாப்பான ஏற்றுமதி தேதி: ${safeDate}.`
      : `Saakshin ஆலோசனை (${plotId}): ${spray} பரிந்துரைக்கப்பட்டது. ${days} நாட்களில் (${safeDate}) அறுவடை பாதுகாப்பானது.`;
  }
  return delayDays > 0
    ? `Saakshin Advisory (${plotId}): Apply ${spray}. Delay harvest by ${delayDays} days to clear EU MRL. Earliest Safe Export: ${safeDate}.`
    : `Saakshin Advisory (${plotId}): ${spray} logged. Harvest in ${days} days (${safeDate}) is EU MRL compliant.`;
}

export function parseOfflineText(text, language, fallbackPlotId = 'PLOT-12') {
  const lower = text.toLowerCase();
  const plotMatch = text.match(/plot\s*#?\s*0*(\d+)/i);
  const plotId = plotMatch ? `PLOT-${plotMatch[1].padStart(2, '0')}` : fallbackPlotId;

  let cropIssue = 'Routine Canopy Check';
  if (lower.includes('powdery mildew')) cropIssue = 'Powdery Mildew';
  else if (lower.includes('fruit fly')) cropIssue = 'Fruit Fly Infestation';
  else if (lower.includes('leaf curl')) cropIssue = 'Leaf Curl Virus';
  else if (lower.includes('thrips')) cropIssue = 'Thrips Damage';

  let spray = 'No Chemical Spray';
  if (lower.includes('sulfur')) spray = 'Sulfur Spray';
  else if (lower.includes('neem')) spray = 'Neem Oil Spray (Organic)';
  else if (lower.includes('imidacloprid')) spray = 'Imidacloprid 17.8% SL';
  else if (lower.includes('mancozeb')) spray = 'Mancozeb Fungicide';
  else if (lower.includes('spray')) spray = 'Standard Foliar Spray';

  const daysMatch = text.match(/(\d+)\s*(?:days?|divsat|din|naal)/i);
  const harvestDays = daysMatch ? parseInt(daysMatch[1], 10) : 14;

  const orMatch = lower.match(/(\d+(?:\.\d+)?)\s+or\s+(\d+(?:\.\d+)?)/);
  const tonMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:tonnes?|tons?)/);
  const isAmbiguous = Boolean(orMatch || lower.includes('wind'));
  const options = orMatch
    ? [parseFloat(orMatch[1]), parseFloat(orMatch[2])]
    : isAmbiguous
    ? [4.0, 40.0]
    : [];
  const tonnes = orMatch ? parseFloat(orMatch[1]) : tonMatch ? parseFloat(tonMatch[1]) : 4.0;

  const mrl = classifyMrlLocal(spray, harvestDays);
  const { safeDate, delayDays } = computeSafeExportDateLocal(spray, harvestDays);
  const advisory = buildAdvisoryLocal(plotId, spray, harvestDays, safeDate, delayDays, language);

  const dosageMatch = text.match(/(\d+(?:\.\d+)?\s*(?:ml|g|gm|kg|l)\s*(?:\/|per)\s*(?:l|liter|litre|acre))/i);
  const dosage = dosageMatch ? dosageMatch[1].replace(/\s+per\s+/i, '/') : 'Standard label dose';
  let growthStage = 'Pre-Harvest';
  if (lower.includes('veraison')) growthStage = 'Veraison';
  else if (lower.includes('flowering')) growthStage = 'Flowering';
  else if (lower.includes('berry setting')) growthStage = 'Berry Setting';
  else if (lower.includes('fruit setting') || lower.includes('fruit-setting')) growthStage = 'Fruit Setting';
  else if (lower.includes('maturity')) growthStage = 'Maturity';

  return {
    plot_id: plotId,
    crop_issue: cropIssue,
    spray_advised: spray,
    dosage,
    growth_stage: growthStage,
    estimated_harvest_days: harvestDays,
    projected_yield_tonnes: tonnes,
    yield_grade: lower.includes('grade b') ? 'Grade B' : 'Grade A',
    mrl_risk: mrl.risk,
    mrl_reason: mrl.reason,
    phi_reason: mrl.reason,
    safe_export_date: safeDate,
    delay_days: delayDays,
    farmer_advisory_text: advisory,
    is_ambiguous: isAmbiguous,
    ambiguity_warning: isAmbiguous ? 'High wind noise / ambiguous tonnage detected' : null,
    clarification_options: options,
    transcript: text,
    language,
  };
}
