import 'dart:convert';

class MrlResult {
  const MrlResult({required this.risk, required this.reason});
  final String risk; // Low | Medium | High
  final String reason;
}

/// Deterministic MRL compliance classifier shared with the backend rule:
/// Chemical spray within 14 days of harvest = High risk.
MrlResult classifyMrlRisk(String sprayAdvised, int harvestDays) {
  final lower = sprayAdvised.toLowerCase();
  const organicTerms = ['neem', 'bio', 'organic', 'none', 'water', 'no chemical'];
  const chemicalTerms = [
    'sulfur',
    'sulphur',
    'imidacloprid',
    'mancozeb',
    'carbendazim',
    'chlorpyrifos',
    'copper',
    'fungicide',
    'pesticide',
    'insecticide',
    'chemical',
    'spray',
  ];

  final isOrganic = organicTerms.any(lower.contains);
  final isChemical = !isOrganic && chemicalTerms.any(lower.contains);

  if (isChemical) {
    if (harvestDays <= 14) {
      return MrlResult(
        risk: 'High',
        reason: 'Chemical spray ($sprayAdvised) within ${harvestDays}d of harvest (<=14d PHI limit).',
      );
    }
    if (harvestDays <= 21) {
      return MrlResult(
        risk: 'Medium',
        reason: 'Chemical spray ($sprayAdvised) with ${harvestDays}d buffer (15-21d review window).',
      );
    }
  }
  return MrlResult(
    risk: 'Low',
    reason: 'Compliant pre-harvest window (${harvestDays}d) for $sprayAdvised.',
  );
}

class InspectionStructured {
  InspectionStructured({
    required this.plotId,
    required this.cropIssue,
    required this.sprayAdvised,
    required this.estimatedHarvestDays,
    required this.projectedYieldTonnes,
    required this.yieldGrade,
    required this.mrlRisk,
    required this.mrlReason,
    this.isAmbiguous = false,
    this.ambiguityField,
    this.ambiguityWarning,
    this.clarificationOptions = const [],
    this.transcript = '',
    this.language = 'English',
    this.sttProvider = 'deterministic',
  });

  final String plotId;
  final String cropIssue;
  final String sprayAdvised;
  final int estimatedHarvestDays;
  final double projectedYieldTonnes;
  final String yieldGrade;
  final String mrlRisk;
  final String mrlReason;
  final bool isAmbiguous;
  final String? ambiguityField;
  final String? ambiguityWarning;
  final List<double> clarificationOptions;
  final String transcript;
  final String language;
  final String sttProvider;

  factory InspectionStructured.fromJson(Map<String, dynamic> json) {
    return InspectionStructured(
      plotId: json['plot_id'] as String? ?? 'PLOT-12',
      cropIssue: json['crop_issue'] as String? ?? 'Routine Canopy Check',
      sprayAdvised: json['spray_advised'] as String? ?? 'No Chemical Spray',
      estimatedHarvestDays: (json['estimated_harvest_days'] as num?)?.toInt() ?? 14,
      projectedYieldTonnes: (json['projected_yield_tonnes'] as num?)?.toDouble() ?? 4.0,
      yieldGrade: json['yield_grade'] as String? ?? 'Grade A',
      mrlRisk: json['mrl_risk'] as String? ?? 'Low',
      mrlReason: json['mrl_reason'] as String? ?? '',
      isAmbiguous: json['is_ambiguous'] as bool? ?? false,
      ambiguityField: json['ambiguity_field'] as String?,
      ambiguityWarning: json['ambiguity_warning'] as String?,
      clarificationOptions: (json['clarification_options'] as List<dynamic>? ?? [])
          .map((e) => (e as num).toDouble())
          .toList(),
      transcript: json['transcript'] as String? ?? '',
      language: json['language'] as String? ?? 'English',
      sttProvider: json['stt_provider'] as String? ?? 'deterministic',
    );
  }

  /// Offline deterministic parser so Voice Simulation & Offline Mode work without network.
  factory InspectionStructured.parseOffline({
    required String text,
    required String language,
    String? plotIdHint,
  }) {
    final lower = text.toLowerCase();
    final plotMatch = RegExp(r'plot\s*#?\s*0*(\d+)', caseSensitive: false).firstMatch(text);
    final plotId = plotMatch != null
        ? 'PLOT-${int.parse(plotMatch.group(1)!).toString().padLeft(2, '0')}'
        : (plotIdHint ?? 'PLOT-12');

    String cropIssue = 'Routine Canopy Check';
    if (lower.contains('powdery mildew')) cropIssue = 'Powdery Mildew';
    if (lower.contains('fruit fly')) cropIssue = 'Fruit Fly Infestation';
    if (lower.contains('leaf curl')) cropIssue = 'Leaf Curl Virus';
    if (lower.contains('thrips')) cropIssue = 'Thrips Damage';

    String spray = 'No Chemical Spray';
    if (lower.contains('sulfur')) {
      spray = 'Sulfur Spray';
    } else if (lower.contains('neem')) {
      spray = 'Neem Oil Spray (Organic)';
    } else if (lower.contains('imidacloprid')) {
      spray = 'Imidacloprid 17.8% SL';
    } else if (lower.contains('mancozeb')) {
      spray = 'Mancozeb Fungicide';
    } else if (lower.contains('spray')) {
      spray = 'Standard Foliar Spray';
    }

    final daysMatch = RegExp(r'(\d+)\s*(?:days?|divsat|din|naal)', caseSensitive: false).firstMatch(text);
    final harvestDays = daysMatch != null ? int.parse(daysMatch.group(1)!) : 14;

    final orMatch = RegExp(r'(\d+(?:\.\d+)?)\s+or\s+(\d+(?:\.\d+)?)', caseSensitive: false).firstMatch(lower);
    final hasWind = lower.contains('wind') || text.contains('...');
    double tonnes = 5.0;
    bool isAmbiguous = false;
    List<double> options = const [];

    if (orMatch != null) {
      final a = double.parse(orMatch.group(1)!);
      final b = double.parse(orMatch.group(2)!);
      tonnes = a;
      isAmbiguous = true;
      options = [a, b];
    } else {
      final tonMatch = RegExp(r'(\d+(?:\.\d+)?)\s*(?:tonnes?|tons?|mt)', caseSensitive: false).firstMatch(lower);
      if (tonMatch != null) {
        tonnes = double.parse(tonMatch.group(1)!);
      } else if (hasWind) {
        tonnes = 4.0;
        isAmbiguous = true;
        options = const [4.0, 40.0];
      }
    }

    final mrl = classifyMrlRisk(spray, harvestDays);
    return InspectionStructured(
      plotId: plotId,
      cropIssue: cropIssue,
      sprayAdvised: spray,
      estimatedHarvestDays: harvestDays,
      projectedYieldTonnes: tonnes,
      yieldGrade: lower.contains('grade b') ? 'Grade B' : 'Grade A',
      mrlRisk: mrl.risk,
      mrlReason: mrl.reason,
      isAmbiguous: isAmbiguous,
      ambiguityField: isAmbiguous ? 'projected_yield_tonnes' : null,
      ambiguityWarning: isAmbiguous ? 'High wind noise / ambiguous tonnage detected' : null,
      clarificationOptions: options,
      transcript: text.trim(),
      language: language,
      sttProvider: 'offline-parser',
    );
  }
}

class InspectionRecord {
  InspectionRecord({
    required this.id,
    required this.plotId,
    required this.cropIssue,
    required this.sprayAdvised,
    required this.estimatedHarvestDays,
    required this.projectedYieldTonnes,
    required this.yieldGrade,
    required this.mrlRisk,
    required this.mrlReason,
    required this.transcript,
    required this.language,
    required this.createdAt,
    this.photoPath,
    this.syncedFromOffline = false,
  });

  final String id;
  final String plotId;
  final String cropIssue;
  final String sprayAdvised;
  final int estimatedHarvestDays;
  final double projectedYieldTonnes;
  final String yieldGrade;
  final String mrlRisk;
  final String mrlReason;
  final String transcript;
  final String language;
  final String createdAt;
  final String? photoPath;
  final bool syncedFromOffline;

  factory InspectionRecord.fromJson(Map<String, dynamic> json) {
    return InspectionRecord(
      id: json['id'] as String? ?? '',
      plotId: json['plot_id'] as String? ?? '',
      cropIssue: json['crop_issue'] as String? ?? '',
      sprayAdvised: json['spray_advised'] as String? ?? '',
      estimatedHarvestDays: (json['estimated_harvest_days'] as num?)?.toInt() ?? 14,
      projectedYieldTonnes: (json['projected_yield_tonnes'] as num?)?.toDouble() ?? 0.0,
      yieldGrade: json['yield_grade'] as String? ?? 'Grade A',
      mrlRisk: json['mrl_risk'] as String? ?? 'Low',
      mrlReason: json['mrl_reason'] as String? ?? '',
      transcript: json['transcript'] as String? ?? '',
      language: json['language'] as String? ?? 'English',
      createdAt: json['created_at'] as String? ?? '',
      photoPath: json['photo_path'] as String?,
      syncedFromOffline: json['synced_from_offline'] as bool? ?? false,
    );
  }
}

class PlotSummary {
  PlotSummary({
    required this.id,
    required this.name,
    required this.farmer,
    required this.crop,
    required this.region,
    required this.areaAcres,
    required this.latestMrlRisk,
    required this.latestHarvestDays,
    required this.projectedYieldTonnes,
    required this.inspections,
  });

  final String id;
  final String name;
  final String farmer;
  final String crop;
  final String region;
  final double areaAcres;
  final String latestMrlRisk;
  final int latestHarvestDays;
  final double projectedYieldTonnes;
  final List<InspectionRecord> inspections;

  factory PlotSummary.fromJson(Map<String, dynamic> json) {
    final list = (json['inspections'] as List<dynamic>? ?? [])
        .map((e) => InspectionRecord.fromJson(e as Map<String, dynamic>))
        .toList();
    return PlotSummary(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? '',
      farmer: json['farmer'] as String? ?? '',
      crop: json['crop'] as String? ?? '',
      region: json['region'] as String? ?? '',
      areaAcres: (json['area_acres'] as num?)?.toDouble() ?? 5.0,
      latestMrlRisk: json['latest_mrl_risk'] as String? ?? 'Low',
      latestHarvestDays: (json['latest_harvest_days'] as num?)?.toInt() ?? 14,
      projectedYieldTonnes: (json['projected_yield_tonnes'] as num?)?.toDouble() ?? 0.0,
      inspections: list,
    );
  }

  static List<PlotSummary> defaultSeedPlots() {
    const raw = [
      {
        'id': 'PLOT-12',
        'name': 'Plot 12 – Patil Farm',
        'farmer': 'Rajesh Patil',
        'crop': 'Grapes (Thompson Seedless)',
        'region': 'Nashik, Maharashtra',
        'area_acres': 4.5,
        'latest_mrl_risk': 'High',
        'latest_harvest_days': 12,
        'projected_yield_tonnes': 4.0,
        'inspections': [],
      },
      {
        'id': 'PLOT-07',
        'name': 'Plot 07 – Deshmukh Farm',
        'farmer': 'Suresh Deshmukh',
        'crop': 'Pomegranates (Bhagwa)',
        'region': 'Solapur, Maharashtra',
        'area_acres': 6.0,
        'latest_mrl_risk': 'Medium',
        'latest_harvest_days': 18,
        'projected_yield_tonnes': 5.2,
        'inspections': [],
      },
      {
        'id': 'PLOT-19',
        'name': 'Plot 19 – Murugan Farm',
        'farmer': 'K. Murugan',
        'crop': 'Mangoes (Alphonso)',
        'region': 'Krishnagiri, Tamil Nadu',
        'area_acres': 8.0,
        'latest_mrl_risk': 'Low',
        'latest_harvest_days': 18,
        'projected_yield_tonnes': 6.0,
        'inspections': [],
      },
      {
        'id': 'PLOT-04',
        'name': 'Plot 04 – Reddy Farm',
        'farmer': 'Venkat Reddy',
        'crop': 'Chillies (Teja S17)',
        'region': 'Guntur, Andhra Pradesh',
        'area_acres': 5.0,
        'latest_mrl_risk': 'High',
        'latest_harvest_days': 10,
        'projected_yield_tonnes': 3.5,
        'inspections': [],
      },
      {
        'id': 'PLOT-22',
        'name': 'Plot 22 – Kulkarni Farm',
        'farmer': 'Anil Kulkarni',
        'crop': 'Onions (Nashik Red)',
        'region': 'Lasalgaon, Maharashtra',
        'area_acres': 7.5,
        'latest_mrl_risk': 'High',
        'latest_harvest_days': 6,
        'projected_yield_tonnes': 8.0,
        'inspections': [],
      },
    ];
    return raw.map((e) => PlotSummary.fromJson(e)).toList();
  }
}

class OfflineQueuedInspection {
  OfflineQueuedInspection({
    required this.localId,
    required this.plotId,
    required this.cropIssue,
    required this.sprayAdvised,
    required this.estimatedHarvestDays,
    required this.projectedYieldTonnes,
    required this.yieldGrade,
    required this.transcript,
    required this.language,
    required this.recordedAt,
    this.photoPath,
  });

  final String localId;
  final String plotId;
  final String cropIssue;
  final String sprayAdvised;
  final int estimatedHarvestDays;
  final double projectedYieldTonnes;
  final String yieldGrade;
  final String transcript;
  final String language;
  final String recordedAt;
  final String? photoPath;

  Map<String, dynamic> toJson() => {
        'local_id': localId,
        'plot_id': plotId,
        'crop_issue': cropIssue,
        'spray_advised': sprayAdvised,
        'estimated_harvest_days': estimatedHarvestDays,
        'projected_yield_tonnes': projectedYieldTonnes,
        'yield_grade': yieldGrade,
        'transcript': transcript,
        'language': language,
        'photo_path': photoPath,
        'synced_from_offline': true,
        'recorded_at': recordedAt,
      };

  factory OfflineQueuedInspection.fromJson(Map<String, dynamic> json) {
    return OfflineQueuedInspection(
      localId: json['local_id'] as String? ?? '',
      plotId: json['plot_id'] as String? ?? 'PLOT-12',
      cropIssue: json['crop_issue'] as String? ?? '',
      sprayAdvised: json['spray_advised'] as String? ?? '',
      estimatedHarvestDays: (json['estimated_harvest_days'] as num?)?.toInt() ?? 14,
      projectedYieldTonnes: (json['projected_yield_tonnes'] as num?)?.toDouble() ?? 4.0,
      yieldGrade: json['yield_grade'] as String? ?? 'Grade A',
      transcript: json['transcript'] as String? ?? '',
      language: json['language'] as String? ?? 'English',
      recordedAt: json['recorded_at'] as String? ?? '',
      photoPath: json['photo_path'] as String?,
    );
  }

  static String encodeList(List<OfflineQueuedInspection> items) =>
      jsonEncode(items.map((e) => e.toJson()).toList());

  static List<OfflineQueuedInspection> decodeList(String raw) {
    final decoded = jsonDecode(raw) as List<dynamic>;
    return decoded
        .map((e) => OfflineQueuedInspection.fromJson(e as Map<String, dynamic>))
        .toList();
  }
}
