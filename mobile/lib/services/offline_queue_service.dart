import 'package:shared_preferences/shared_preferences.dart';

import '../models/inspection_models.dart';
import 'api_service.dart';

class OfflineQueueService {
  static const String _queueKey = 'saakshin_pending_inspections_v1';

  Future<List<OfflineQueuedInspection>> loadQueue() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_queueKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      return OfflineQueuedInspection.decodeList(raw);
    } catch (_) {
      return [];
    }
  }

  Future<int> enqueue(OfflineQueuedInspection item) async {
    final queue = await loadQueue();
    queue.add(item);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_queueKey, OfflineQueuedInspection.encodeList(queue));
    return queue.length;
  }

  Future<int> syncAll(ApiService api) async {
    final queue = await loadQueue();
    if (queue.isEmpty) return 0;

    final remaining = <OfflineQueuedInspection>[];
    int synced = 0;

    for (final item in queue) {
      try {
        await api.submitInspection(
          plotId: item.plotId,
          cropIssue: item.cropIssue,
          sprayAdvised: item.sprayAdvised,
          estimatedHarvestDays: item.estimatedHarvestDays,
          projectedYieldTonnes: item.projectedYieldTonnes,
          yieldGrade: item.yieldGrade,
          transcript: item.transcript,
          language: item.language,
          photoPath: item.photoPath,
          syncedFromOffline: true,
          recordedAt: item.recordedAt,
        );
        synced++;
      } catch (_) {
        remaining.add(item);
      }
    }

    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_queueKey, OfflineQueuedInspection.encodeList(remaining));
    return synced;
  }
}
