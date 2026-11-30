import 'dart:math' as math;
import 'package:flutter/material.dart';

import '../models/inspection_models.dart';
import '../theme/saakshin_theme.dart';
import '../widgets/mrl_badge.dart';
import '../widgets/plot_ledger_sheet.dart';

class ManagerTab extends StatelessWidget {
  const ManagerTab({
    super.key,
    required this.plots,
    required this.pendingSyncCount,
    required this.onRefresh,
  });

  final List<PlotSummary> plots;
  final int pendingSyncCount;
  final Future<void> Function() onRefresh;

  @override
  Widget build(BuildContext context) {
    final plotsMonitored = plots.length;
    final harvest14DayTonnes = plots
        .where((p) => p.latestHarvestDays <= 14)
        .fold<double>(0.0, (sum, p) => sum + p.projectedYieldTonnes);
    final harvest7DayTonnes = plots
        .where((p) => p.latestHarvestDays <= 7)
        .fold<double>(0.0, (sum, p) => sum + p.projectedYieldTonnes);
    final harvest30DayTonnes = plots
        .where((p) => p.latestHarvestDays <= 30)
        .fold<double>(0.0, (sum, p) => sum + p.projectedYieldTonnes);

    final mrlAlerts = plots
        .where((p) => p.latestMrlRisk == 'High' || p.latestMrlRisk == 'Medium')
        .toList();

    final totalInspections = plots.fold<int>(0, (s, p) => s + p.inspections.length);
    final syncRate = (totalInspections + pendingSyncCount) == 0
        ? 100
        : ((totalInspections / (totalInspections + pendingSyncCount)) * 100).round();

    return RefreshIndicator(
      color: SaakshinColors.forestGreen,
      onRefresh: onRefresh,
      child: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          // 2x2 KPI Grid
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 1.55,
            children: [
              _KpiCard(
                label: 'Plots Monitored',
                value: '$plotsMonitored',
                icon: Icons.agriculture_rounded,
                accent: SaakshinColors.forestGreen,
              ),
              _KpiCard(
                label: '14-Day Harvest',
                value: '${harvest14DayTonnes.toStringAsFixed(1)} t',
                icon: Icons.local_shipping_rounded,
                accent: SaakshinColors.forestGreenLight,
              ),
              _KpiCard(
                label: 'MRL Alerts',
                value: '${mrlAlerts.length}',
                icon: Icons.warning_amber_rounded,
                accent: mrlAlerts.isEmpty
                    ? SaakshinColors.riskLowFg
                    : SaakshinColors.riskHighFg,
              ),
              _KpiCard(
                label: 'On-Site Sync Rate',
                value: '$syncRate%',
                icon: Icons.cloud_done_rounded,
                accent: SaakshinColors.forestGreen,
              ),
            ],
          ),

          const SizedBox(height: 14),

          // Harvest Forecast Bar Chart (7 Days, 14 Days, 30 Days)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Harvest Forecast (Projected Tonnes)',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: SaakshinColors.slateText,
                    ),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Cumulative export-grade volume across upcoming windows',
                    style: TextStyle(fontSize: 12, color: SaakshinColors.mutedText),
                  ),
                  const SizedBox(height: 16),
                  _HarvestForecastChart(
                    day7: harvest7DayTonnes,
                    day14: harvest14DayTonnes,
                    day30: harvest30DayTonnes,
                  ),
                ],
              ),
            ),
          ),

          const SizedBox(height: 14),

          // MRL Compliance Alerts List
          const Text(
            'MRL COMPLIANCE ALERTS',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.6,
              color: SaakshinColors.mutedText,
            ),
          ),
          const SizedBox(height: 6),
          if (mrlAlerts.isEmpty)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(14),
                child: Text('All monitored plots are within safe EU/APEDA MRL limits.'),
              ),
            )
          else
            ...mrlAlerts.map((plot) {
              final latest = plot.inspections.isNotEmpty ? plot.inspections.first : null;
              return Card(
                margin: const EdgeInsets.only(bottom: 8),
                child: ListTile(
                  onTap: () => _openLedger(context, plot),
                  leading: CircleAvatar(
                    backgroundColor: plot.latestMrlRisk == 'High'
                        ? SaakshinColors.riskHighBg
                        : SaakshinColors.riskMediumBg,
                    child: Icon(
                      Icons.science_rounded,
                      color: plot.latestMrlRisk == 'High'
                          ? SaakshinColors.riskHighFg
                          : SaakshinColors.riskMediumFg,
                    ),
                  ),
                  title: Text(
                    plot.name,
                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                  ),
                  subtitle: Text(
                    latest != null
                        ? '${latest.sprayAdvised} • ${latest.estimatedHarvestDays}d to harvest'
                        : '${plot.latestHarvestDays}d to harvest',
                    style: const TextStyle(fontSize: 12),
                  ),
                  trailing: MrlBadge(risk: plot.latestMrlRisk, compact: true),
                ),
              );
            }),

          const SizedBox(height: 14),

          // Longitudinal Plot Ledger
          const Text(
            'LONGITUDINAL PLOT LEDGER (TAP TO INSPECT)',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.6,
              color: SaakshinColors.mutedText,
            ),
          ),
          const SizedBox(height: 6),
          ...plots.map((plot) {
            return Card(
              margin: const EdgeInsets.only(bottom: 8),
              child: ListTile(
                onTap: () => _openLedger(context, plot),
                title: Text(
                  plot.name,
                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                ),
                subtitle: Text(
                  '${plot.crop} • ${plot.inspections.length} logs • ${plot.projectedYieldTonnes}t',
                  style: const TextStyle(fontSize: 12, color: SaakshinColors.mutedText),
                ),
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    MrlBadge(risk: plot.latestMrlRisk, compact: true),
                    const SizedBox(width: 4),
                    const Icon(Icons.chevron_right_rounded, color: SaakshinColors.mutedText),
                  ],
                ),
              ),
            );
          }),
        ],
      ),
    );
  }

  void _openLedger(BuildContext context, PlotSummary plot) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => PlotLedgerSheet(plot: plot),
    );
  }
}

class _KpiCard extends StatelessWidget {
  const _KpiCard({
    required this.label,
    required this.value,
    required this.icon,
    required this.accent,
  });

  final String label;
  final String value;
  final IconData icon;
  final Color accent;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Row(
              children: [
                Icon(icon, size: 18, color: accent),
                const Spacer(),
              ],
            ),
            Text(
              value,
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w900,
                color: accent,
              ),
            ),
            Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: SaakshinColors.mutedText,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _HarvestForecastChart extends StatelessWidget {
  const _HarvestForecastChart({
    required this.day7,
    required this.day14,
    required this.day30,
  });

  final double day7;
  final double day14;
  final double day30;

  @override
  Widget build(BuildContext context) {
    final maxVal = math.max(10.0, math.max(day7, math.max(day14, day30)));
    return SizedBox(
      height: 150,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        mainAxisAlignment: MainAxisAlignment.spaceEvenly,
        children: [
          _BarColumn(label: '7 Days', value: day7, maxVal: maxVal, color: const Color(0xFF15803D)),
          _BarColumn(label: '14 Days', value: day14, maxVal: maxVal, color: SaakshinColors.forestGreen),
          _BarColumn(label: '30 Days', value: day30, maxVal: maxVal, color: const Color(0xFF064E3B)),
        ],
      ),
    );
  }
}

class _BarColumn extends StatelessWidget {
  const _BarColumn({
    required this.label,
    required this.value,
    required this.maxVal,
    required this.color,
  });

  final String label;
  final double value;
  final double maxVal;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final ratio = (value / maxVal).clamp(0.08, 1.0);
    return Column(
      mainAxisAlignment: MainAxisAlignment.end,
      children: [
        Text(
          '${value.toStringAsFixed(1)} t',
          style: const TextStyle(
            fontWeight: FontWeight.w800,
            fontSize: 13,
            color: SaakshinColors.slateText,
          ),
        ),
        const SizedBox(height: 6),
        AnimatedContainer(
          duration: const Duration(milliseconds: 350),
          width: 56,
          height: 95 * ratio,
          decoration: BoxDecoration(
            color: color,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(8)),
          ),
        ),
        const SizedBox(height: 6),
        Text(
          label,
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            color: SaakshinColors.mutedText,
          ),
        ),
      ],
    );
  }
}
