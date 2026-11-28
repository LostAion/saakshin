const QUEUE_KEY = 'saakshin_pending_inspections_v2';
const CACHE_KEY = 'saakshin_cached_plots_v2';

// Mirrors backend/services/risk_engine.py PHI_LOOKUP
const PHI_LOOKUP = [
  [['neem', 'organic', 'bio-fungicide', 'biofungicide', 'no chemical', 'no spray', 'trichoderma', 'water', 'none'], 0, 'Organic / Zero-PHI'],
  [['carbendazim'], 25, 'Carbendazim'],
  [['imidacloprid'], 21, 'Imidacloprid'],
  [['chlorpyrifos'], 21, 'Chlorpyrifos'],
  [['mancozeb'], 15, 'Mancozeb'],
  [['acephate'], 15, 'Acephate'],
  [['propiconazole'], 15, 'Propiconazole'],
  [['copper oxychloride', 'copper'], 14, 'Copper Oxychloride'],
  [['dimethoate'], 14, 'Dimethoate'],
  [['hexaconazole'], 14, 'Hexaconazole'],
  [['thiamethoxam'], 14, 'Thiamethoxam'],
  [['sulfur', 'sulphur'], 10, 'Sulfur'],
  [['azoxystrobin'], 7, 'Azoxystrobin'],
  [['emamectin'], 7, 'Emamectin Benzoate'],
  [['gibberellic', 'ga3'], 7, 'Gibberellic Acid'],
];

export const PHI_REFERENCE_LIST = PHI_LOOKUP.map(([, phiDays, name]) => ({
  name,
  phiDays,
}));

export function getQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function saveQueue(q) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
    return true;
  } catch {
    return false;
  }
}

export function getCachedPlots() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function saveCachedPlots(plots) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(plots));
  } catch {
    // ignore storage quota failure for read cache
  }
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

export function lookupPhiDaysLocal(sprayAdvised) {
  const lower = (sprayAdvised || '').trim().toLowerCase();
  if (!lower) {
    return { phiDays: 0, label: 'No Chemical Spray', isOrganic: true };
  }
  for (const [keywords, days, label] of PHI_LOOKUP) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return { phiDays: days, label, isOrganic: days === 0 };
    }
  }
  return { phiDays: 14, label: sprayAdvised.trim(), isOrganic: false };
}

export function evaluatePhiAndMrlLocal(sprayAdvised, estimatedHarvestDays) {
  const days = Math.max(0, Math.min(365, Number.isFinite(Number(estimatedHarvestDays)) ? Number(estimatedHarvestDays) : 14));
  const { phiDays, label, isOrganic } = lookupPhiDaysLocal(sprayAdvised);
  const delayDays = Math.max(0, phiDays - days);

  const dt = new Date();
  dt.setDate(dt.getDate() + days + delayDays);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  const safeDate = `${year}-${month}-${day}`;

  let risk = 'Low';
  let reason = '';
  if (isOrganic || phiDays === 0) {
    risk = 'Low';
    reason = `${sprayAdvised || label} is organic (0-day PHI) — cleared for export.`;
  } else if (days < phiDays) {
    risk = 'High';
    reason = `${label} requires a ${phiDays}-day PHI — harvest in ${days}d violates EU MRL by ${delayDays} days.`;
  } else if (days <= phiDays + 5) {
    risk = 'Medium';
    reason = `${label} requires a ${phiDays}-day PHI — harvest in ${days}d is within a tight 5-day buffer.`;
  } else {
    risk = 'Low';
    reason = `${label} (${phiDays}-day PHI) cleared with ${days - phiDays}d safety margin.`;
  }

  return { phiDays, delayDays, safeDate, risk, reason };
}

export function classifyMrlLocal(spray, days) {
  const res = evaluatePhiAndMrlLocal(spray, days);
  return { risk: res.risk, reason: res.reason };
}

export function computeSafeExportDateLocal(spray, days) {
  const res = evaluatePhiAndMrlLocal(spray, days);
  return { safeDate: res.safeDate, delayDays: res.delayDays };
}

export function buildAdvisoryLocal(plotId, spray, days, safeDate, delayDays, language) {
  const lang = (language || 'English').trim().toLowerCase();
  if (lang === 'marathi' || lang === 'mr') {
    return delayDays > 0
      ? `Saakshin सल्ला (${plotId}): ${spray} फवारणी करा. EU MRL तपासणीसाठी काढणी ${delayDays} दिवस पुढे ढकला. सुरक्षित निर्यात तारीख: ${safeDate}.`
      : `Saakshin सल्ला (${plotId}): ${spray} वापरू शकता. ${days} दिवसांत (${safeDate}) काढणी सुरक्षित आहे.`;
  }
  if (lang === 'hindi' || lang === 'hi') {
    return delayDays > 0
      ? `Saakshin सलाह (${plotId}): ${spray} का छिड़काव करें। EU MRL पास करने के लिए कटाई ${delayDays} दिन टालें। सुरक्षित निर्यात तिथि: ${safeDate}।`
      : `Saakshin सलाह (${plotId}): ${spray} लागू है। ${days} दिनों में (${safeDate}) कटाई सुरक्षित है।`;
  }
  if (lang === 'tamil' || lang === 'ta') {
    return delayDays > 0
      ? `Saakshin ஆலோசனை (${plotId}): ${spray} தெளிக்கவும். EU MRL பாதுகாப்பிற்கு அறுவடையை ${delayDays} நாட்கள் தள்ளி வைக்கவும். பாதுகாப்பான ஏற்றுமதி தேதி: ${safeDate}.`
      : `Saakshin ஆலோசனை (${plotId}): ${spray} பரிந்துரைக்கப்பட்டது. ${days} நாட்களில் (${safeDate}) அறுவடை பாதுகாப்பானது.`;
  }
  if (lang === 'telugu' || lang === 'te') {
    return delayDays > 0
      ? `Saakshin సూచన (${plotId}): ${spray} పిచికారీ చేయండి. EU MRL కోసం కోతను ${delayDays} రోజులు వాయిదా వేయండి. సురక్షిత ఎగుమతి తేదీ: ${safeDate}.`
      : `Saakshin సూచన (${plotId}): ${spray} సూచించబడింది. ${days} రోజుల్లో (${safeDate}) కోత సురక్షితం.`;
  }
  if (lang === 'kannada' || lang === 'kn') {
    return delayDays > 0
      ? `Saakshin ಸಲಹೆ (${plotId}): ${spray} ಸಿಂಪಡಿಸಿ. EU MRL ಗಾಗಿ ಕೊಯ್ಲನ್ನು ${delayDays} ದಿನ ಮುಂದೂಡಿ. ಸುರಕ್ಷಿತ ರಫ್ತು ದಿನಾಂಕ: ${safeDate}.`
      : `Saakshin ಸಲಹೆ (${plotId}): ${spray} ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ. ${days} ದಿನಗಳಲ್ಲಿ (${safeDate}) ಕೊಯ್ಲು ಸುರಕ್ಷಿತವಾಗಿದೆ.`;
  }
  return delayDays > 0
    ? `Saakshin Advisory (${plotId}): Apply ${spray}. Delay harvest by ${delayDays} days to clear EU MRL. Earliest Safe Export: ${safeDate}.`
    : `Saakshin Advisory (${plotId}): ${spray} logged. Harvest in ${days} days (${safeDate}) is EU MRL compliant.`;
}

function extractCropIssueLocal(text) {
  const lower = text.toLowerCase();
  const issues = [
    ['powdery mildew', 'Powdery Mildew'],
    ['downy mildew', 'Downy Mildew'],
    ['fruit fly', 'Fruit Fly Infestation'],
    ['thrips', 'Thrips Damage'],
    ['anthracnose', 'Anthracnose'],
    ['purple blotch', 'Purple Blotch'],
    ['leaf curl', 'Leaf Curl Virus'],
    ['mite', 'Red Spider Mite'],
    ['blight', 'Early Blight'],
  ];
  for (const [needle, label] of issues) {
    if (lower.includes(needle)) return label;
  }
  return 'Routine Canopy Check';
}

function extractSprayLocal(text) {
  const lower = text.toLowerCase();
  const sprays = [
    ['imidacloprid', 'Imidacloprid 17.8% SL'],
    ['carbendazim', 'Carbendazim Spray'],
    ['chlorpyrifos', 'Chlorpyrifos 20% EC'],
    ['mancozeb', 'Mancozeb Fungicide'],
    ['acephate', 'Acephate 75% SP'],
    ['propiconazole', 'Propiconazole 25% EC'],
    ['hexaconazole', 'Hexaconazole 5% EC'],
    ['dimethoate', 'Dimethoate 30% EC'],
    ['thiamethoxam', 'Thiamethoxam 25% WG'],
    ['copper', 'Copper Oxychloride'],
    ['azoxystrobin', 'Azoxystrobin 23% SC'],
    ['emamectin', 'Emamectin Benzoate'],
    ['gibberellic', 'Gibberellic Acid (GA3)'],
    ['sulfur', 'Sulfur Spray'],
    ['sulphur', 'Sulfur Spray'],
    ['neem oil', 'Neem Oil Spray (Organic)'],
    ['neem', 'Neem Oil Spray (Organic)'],
    ['bio-fungicide', 'Bio-Fungicide (Organic)'],
    ['organic', 'Organic Bio-Spray'],
    ['spray', 'Standard Foliar Spray'],
  ];
  for (const [needle, label] of sprays) {
    if (lower.includes(needle)) return label;
  }
  return 'No Chemical Spray';
}

function extractDosageLocal(text) {
  const m = text.match(/\b(\d+(?:\.\d+)?\s*(?:ml|g|gm|grams?|kg|l)\s*(?:\/|per)\s*(?:l|liter|litre|acre|ha))\b/i);
  if (!m) return 'Standard label dose';
  return m[1]
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ per /i, '/')
    .replace(/liter/i, 'L')
    .replace(/litre/i, 'L');
}

function extractGrowthStageLocal(text) {
  const lower = text.toLowerCase();
  const stages = [
    ['veraison', 'Veraison'],
    ['berry setting', 'Berry Setting'],
    ['fruit-setting', 'Fruit Setting'],
    ['fruit setting', 'Fruit Setting'],
    ['flowering', 'Flowering'],
    ['maturity', 'Maturity'],
    ['bulb sizing', 'Bulb Sizing'],
    ['vegetative', 'Vegetative'],
  ];
  for (const [needle, label] of stages) {
    if (lower.includes(needle)) return label;
  }
  return 'Pre-Harvest';
}

export function parseOfflineText(text, language, fallbackPlotId = 'PLOT-12') {
  const lower = text.toLowerCase();
  const plotMatch = text.match(/plot\s*#?\s*0*(\d+)/i);
  const plotId = plotMatch ? `PLOT-${plotMatch[1].padStart(2, '0')}` : fallbackPlotId;

  const cropIssue = extractCropIssueLocal(text);
  const spray = extractSprayLocal(text);
  const dosage = extractDosageLocal(text);
  const growthStage = extractGrowthStageLocal(text);

  const daysMatch = text.match(/(\d+)\s*(?:days?|divsat|din|naal|roj|d)\b/i) || text.match(/harvest\s+in\s+(\d+)/i);
  const harvestDays = daysMatch ? Math.max(0, Math.min(365, parseInt(daysMatch[1], 10))) : 14;

  const orMatch = lower.match(/(\d+(?:\.\d+)?)\s+or\s+(\d+(?:\.\d+)?)\s*(?:tonnes?|tons?|mt)?/);
  const tonMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:tonnes?|tons?|mt)\b/);
  const hasWind = lower.includes('wind') || text.includes('...') || lower.includes('unclear') || lower.includes('noise');

  let isAmbiguous = false;
  let options = [];
  let tonnes = 5.0;
  if (orMatch) {
    const o1 = parseFloat(orMatch[1]);
    const o2 = parseFloat(orMatch[2]);
    tonnes = o1;
    isAmbiguous = true;
    options = [o1, o2];
  } else if (tonMatch) {
    const val = parseFloat(tonMatch[1]);
    tonnes = val;
    if (hasWind) {
      isAmbiguous = true;
      options = [val, val < 10 ? val * 10 : Math.round((val / 10) * 10) / 10];
    }
  } else if (hasWind) {
    tonnes = 4.0;
    isAmbiguous = true;
    options = [4.0, 40.0];
  }

  const phi = evaluatePhiAndMrlLocal(spray, harvestDays);
  const advisory = buildAdvisoryLocal(plotId, spray, harvestDays, phi.safeDate, phi.delayDays, language);

  return {
    plot_id: plotId,
    crop_issue: cropIssue,
    spray_advised: spray,
    dosage,
    growth_stage: growthStage,
    estimated_harvest_days: harvestDays,
    projected_yield_tonnes: tonnes,
    yield_grade: lower.includes('grade b') ? 'Grade B' : 'Grade A',
    mrl_risk: phi.risk,
    mrl_reason: phi.reason,
    phi_days: phi.phiDays,
    phi_reason: phi.reason,
    safe_export_date: phi.safeDate,
    delay_days: phi.delayDays,
    farmer_advisory_text: advisory,
    is_ambiguous: isAmbiguous,
    ambiguity_field: isAmbiguous ? 'projected_yield_tonnes' : null,
    ambiguity_warning: isAmbiguous ? 'High wind noise / ambiguous tonnage detected' : null,
    clarification_options: options,
    transcript: text.trim(),
    language,
    stt_provider: 'offline-local',
  };
}

export function applyVoiceCorrectionLocal(currentInspection, correctionText, language = 'English') {
  const updated = { ...currentInspection };
  const text = (correctionText || '').trim();
  const lower = text.toLowerCase();

  const confirmPhrases = ['confirm karo', 'confirm', 'save', 'haan', 'ho', 'yes', 'done'];
  const hasFieldChange = /(?:tonnes?|tons?|days?|yield|harvest|spray|neem|sulfur|imidacloprid|mancozeb|grade|dosage|ml|gram|veraison|flowering)/.test(
    lower
  );
  if (confirmPhrases.some((p) => lower.includes(p)) && !hasFieldChange) {
    return { action: 'confirm', updated_fields: [], updated_inspection: updated };
  }

  const updatedFields = [];
  const tonMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:tonnes?|tons?|mt)\b/) || lower.match(/yield\s+(?:to\s+)?(\d+(?:\.\d+)?)/);
  if (tonMatch) {
    updated.projected_yield_tonnes = parseFloat(tonMatch[1]);
    updatedFields.push('projected_yield_tonnes');
  }

  const daysMatch = lower.match(/(\d+)\s*(?:days?|divsat|din|naal|d)\b/) || lower.match(/harvest\s+(?:to\s+|in\s+)?(\d+)/);
  if (daysMatch) {
    updated.estimated_harvest_days = Math.max(0, Math.min(365, parseInt(daysMatch[1], 10)));
    updatedFields.push('estimated_harvest_days');
  }

  const extractedSpray = extractSprayLocal(text);
  if (extractedSpray !== 'No Chemical Spray' || lower.includes('no spray') || lower.includes('no chemical')) {
    updated.spray_advised = extractedSpray;
    updatedFields.push('spray_advised');
  }

  const extractedDosage = extractDosageLocal(text);
  if (extractedDosage !== 'Standard label dose') {
    updated.dosage = extractedDosage;
    updatedFields.push('dosage');
  }

  if (lower.includes('grade b')) {
    updated.yield_grade = 'Grade B';
    updatedFields.push('yield_grade');
  } else if (lower.includes('grade a')) {
    updated.yield_grade = 'Grade A';
    updatedFields.push('yield_grade');
  }

  const extractedStage = extractGrowthStageLocal(text);
  if (extractedStage !== 'Pre-Harvest') {
    updated.growth_stage = extractedStage;
    updatedFields.push('growth_stage');
  }

  const sprayVal = updated.spray_advised || 'No Chemical Spray';
  const daysVal = Number.isFinite(Number(updated.estimated_harvest_days))
    ? Number(updated.estimated_harvest_days)
    : 14;
  const phi = evaluatePhiAndMrlLocal(sprayVal, daysVal);
  updated.phi_days = phi.phiDays;
  updated.delay_days = phi.delayDays;
  updated.safe_export_date = phi.safeDate;
  updated.mrl_risk = phi.risk;
  updated.mrl_reason = phi.reason;
  updated.phi_reason = phi.reason;
  updated.farmer_advisory_text = buildAdvisoryLocal(
    updated.plot_id || 'PLOT-12',
    sprayVal,
    daysVal,
    phi.safeDate,
    phi.delayDays,
    language || updated.language || 'English'
  );

  return {
    action: 'update',
    updated_fields: updatedFields,
    updated_inspection: updated,
  };
}
