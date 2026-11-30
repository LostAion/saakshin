import 'package:flutter/material.dart';

import 'models/inspection_models.dart';
import 'screens/agronomist_tab.dart';
import 'screens/manager_tab.dart';
import 'services/api_service.dart';
import 'services/offline_queue_service.dart';
import 'theme/saakshin_theme.dart';

void main() {
  runApp(const SaakshinApp());
}

class SaakshinApp extends StatelessWidget {
  const SaakshinApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Saakshin',
      debugShowCheckedModeBanner: false,
      theme: buildSaakshinTheme(),
      home: const SaakshinHome(),
    );
  }
}

class SaakshinHome extends StatefulWidget {
  const SaakshinHome({super.key});

  @override
  State<SaakshinHome> createState() => _SaakshinHomeState();
}

class _SaakshinHomeState extends State<SaakshinHome> {
  final ApiService _apiService = ApiService();
  final OfflineQueueService _offlineQueue = OfflineQueueService();

  int _roleIndex = 0; // 0 = Agronomist, 1 = Manager
  bool _isOffline = false;
  String _selectedLanguage = 'Marathi';
  int _pendingSyncCount = 0;
  List<PlotSummary> _plots = PlotSummary.defaultSeedPlots();

  @override
  void initState() {
    super.initState();
    _loadInitialData();
  }

  Future<void> _loadInitialData() async {
    final queue = await _offlineQueue.loadQueue();
    if (mounted) {
      setState(() => _pendingSyncCount = queue.length);
    }
    await _refreshPlots();
  }

  Future<void> _refreshPlots() async {
    final queue = await _offlineQueue.loadQueue();
    if (mounted) {
      setState(() => _pendingSyncCount = queue.length);
    }
    if (_isOffline) return;

    try {
      final fetched = await _apiService.fetchPlots();
      if (mounted && fetched.isNotEmpty) {
        setState(() => _plots = fetched);
      }
    } catch (_) {
      // Keep cached/default seed plots if backend is temporarily unreachable
    }
  }

  Future<void> _handleOfflineToggle(bool offline) async {
    setState(() => _isOffline = offline);
    if (!offline) {
      final synced = await _offlineQueue.syncAll(_apiService);
      await _refreshPlots();
      if (mounted && synced > 0) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Auto-synced $synced offline inspection(s) to Manager Dashboard!'),
            backgroundColor: SaakshinColors.forestGreen,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Row(
          children: [
            Icon(Icons.eco_rounded, size: 22),
            SizedBox(width: 8),
            Text(
              'Saakshin',
              style: TextStyle(fontWeight: FontWeight.w900, letterSpacing: 0.3),
            ),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: SegmentedButton<int>(
              showSelectedIcon: false,
              style: ButtonStyle(
                backgroundColor: WidgetStateProperty.resolveWith((states) {
                  if (states.contains(WidgetState.selected)) return Colors.white;
                  return SaakshinColors.forestGreenLight;
                }),
                foregroundColor: WidgetStateProperty.resolveWith((states) {
                  if (states.contains(WidgetState.selected)) return SaakshinColors.forestGreen;
                  return Colors.white;
                }),
                visualDensity: VisualDensity.compact,
                side: WidgetStateProperty.all(
                  const BorderSide(color: Colors.white54),
                ),
              ),
              segments: const [
                ButtonSegment(value: 0, label: Text('Agronomist', style: TextStyle(fontSize: 12))),
                ButtonSegment(value: 1, label: Text('Manager', style: TextStyle(fontSize: 12))),
              ],
              selected: {_roleIndex},
              onSelectionChanged: (sel) => setState(() => _roleIndex = sel.first),
            ),
          ),
        ],
      ),
      body: IndexedStack(
        index: _roleIndex,
        children: [
          AgronomistTab(
            plots: _plots,
            isOffline: _isOffline,
            pendingSyncCount: _pendingSyncCount,
            selectedLanguage: _selectedLanguage,
            onLanguageChanged: (lang) => setState(() => _selectedLanguage = lang),
            onOfflineToggled: _handleOfflineToggle,
            onInspectionSaved: _refreshPlots,
            apiService: _apiService,
            offlineQueue: _offlineQueue,
          ),
          ManagerTab(
            plots: _plots,
            pendingSyncCount: _pendingSyncCount,
            onRefresh: _refreshPlots,
          ),
        ],
      ),
    );
  }
}
