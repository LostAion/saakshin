import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';

import '../config/api_config.dart';
import '../models/inspection_models.dart';

class ApiService {
  ApiService({http.Client? client}) : _client = client ?? http.Client();

  final http.Client _client;

  Uri _uri(String path) => Uri.parse('${ApiConfig.baseUrl}$path');

  Future<List<PlotSummary>> fetchPlots() async {
    final resp = await _client.get(_uri('/api/plots')).timeout(ApiConfig.timeout);
    if (resp.statusCode >= 400) {
      throw Exception('Failed to load plots (${resp.statusCode})');
    }
    final list = jsonDecode(resp.body) as List<dynamic>;
    return list.map((e) => PlotSummary.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<InspectionStructured> inspectAudio({
    required String filePath,
    required String language,
    String? plotId,
  }) async {
    final req = http.MultipartRequest('POST', _uri('/api/inspect/audio'))
      ..fields['language'] = language;
    if (plotId != null && plotId.isNotEmpty) {
      req.fields['plot_id'] = plotId;
    }

    final ext = filePath.split('.').last.toLowerCase();
    final subtype = ext == 'wav' ? 'wav' : (ext == 'webm' ? 'webm' : 'm4a');
    req.files.add(
      await http.MultipartFile.fromPath(
        'file',
        filePath,
        contentType: MediaType('audio', subtype),
      ),
    );

    final streamed = await req.send().timeout(ApiConfig.timeout);
    final resp = await http.Response.fromStream(streamed);
    if (resp.statusCode >= 400) {
      throw Exception('Audio inspection failed (${resp.statusCode})');
    }
    return InspectionStructured.fromJson(jsonDecode(resp.body) as Map<String, dynamic>);
  }

  Future<InspectionStructured> inspectText({
    required String text,
    required String language,
    String? plotId,
  }) async {
    final resp = await _client
        .post(
          _uri('/api/inspect/text'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({
            'text': text,
            'language': language,
            if (plotId != null) 'plot_id': plotId,
          }),
        )
        .timeout(ApiConfig.timeout);
    if (resp.statusCode >= 400) {
      throw Exception('Text inspection failed (${resp.statusCode})');
    }
    return InspectionStructured.fromJson(jsonDecode(resp.body) as Map<String, dynamic>);
  }

  Future<InspectionRecord> submitInspection({
    required String plotId,
    required String cropIssue,
    required String sprayAdvised,
    required int estimatedHarvestDays,
    required double projectedYieldTonnes,
    required String yieldGrade,
    required String transcript,
    required String language,
    String? photoPath,
    bool syncedFromOffline = false,
    String? recordedAt,
  }) async {
    final resp = await _client
        .post(
          _uri('/api/inspections'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({
            'plot_id': plotId,
            'crop_issue': cropIssue,
            'spray_advised': sprayAdvised,
            'estimated_harvest_days': estimatedHarvestDays,
            'projected_yield_tonnes': projectedYieldTonnes,
            'yield_grade': yieldGrade,
            'transcript': transcript,
            'language': language,
            'photo_path': photoPath,
            'synced_from_offline': syncedFromOffline,
            if (recordedAt != null) 'recorded_at': recordedAt,
          }),
        )
        .timeout(ApiConfig.timeout);

    if (resp.statusCode >= 400) {
      throw Exception('Submit inspection failed (${resp.statusCode})');
    }
    return InspectionRecord.fromJson(jsonDecode(resp.body) as Map<String, dynamic>);
  }
}
