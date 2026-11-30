import 'dart:io';
import 'package:flutter/material.dart';

import '../models/inspection_models.dart';
import '../theme/saakshin_theme.dart';
import 'mrl_badge.dart';

class PlotLedgerSheet extends StatelessWidget {
  const PlotLedgerSheet({super.key, required this.plot});

  final PlotSummary plot;

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      initialChildSize: 0.82,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      expand: false,
      builder: (context, scrollController) {
        return Container(
          decoration: const BoxDecoration(
            color: SaakshinColors.background,
            borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
          ),
          child: Column(
            children: [
              Container(
                margin: const EdgeInsets.only(top: 10, bottom: 8),
                width: 44,
                height: 5,
                decoration: BoxDecoration(
                  color: Colors.grey.shade300,
                  borderRadius: BorderRadius.circular(3),
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            plot.name,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: SaakshinColors.slateText,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${plot.crop} • ${plot.region} • ${plot.areaAcres} acres',
                            style: const TextStyle(
                              fontSize: 13,
                              color: SaakshinColors.mutedText,
                            ),
                          ),
                        ],
                      ),
                    ),
                    MrlBadge(risk: plot.latestMrlRisk),
                  ],
                ),
              ),
              const Divider(height: 1),
              Expanded(
                child: plot.inspections.isEmpty
                    ? const Center(
                        child: Text(
                          'No inspections logged for this plot yet.',
                          style: TextStyle(color: SaakshinColors.mutedText),
                        ),
                      )
                    : ListView.builder(
                        controller: scrollController,
                        padding: const EdgeInsets.all(16),
                        itemCount: plot.inspections.length,
                        itemBuilder: (context, index) {
                          final insp = plot.inspections[index];
                          return _TimelineCard(inspection: insp);
                        },
                      ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _TimelineCard extends StatelessWidget {
  const _TimelineCard({required this.inspection});

  final InspectionRecord inspection;

  @override
  Widget build(BuildContext context) {
    final hasPhoto = inspection.photoPath != null &&
        inspection.photoPath!.isNotEmpty &&
        File(inspection.photoPath!).existsSync();

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Text(
                  inspection.createdAt.split('T').first,
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                    color: SaakshinColors.forestGreen,
                  ),
                ),
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                  decoration: BoxDecoration(
                    color: SaakshinColors.border.withValues(alpha: 0.5),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    inspection.language,
                    style: const TextStyle(fontSize: 11, color: SaakshinColors.mutedText),
                  ),
                ),
                if (inspection.syncedFromOffline) ...[
                  const SizedBox(width: 6),
                  const Icon(Icons.cloud_done_outlined, size: 15, color: SaakshinColors.forestGreen),
                ],
                const Spacer(),
                MrlBadge(risk: inspection.mrlRisk, compact: true),
              ],
            ),
            const SizedBox(height: 10),
            if (inspection.transcript.isNotEmpty) ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: SaakshinColors.mintSurface,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: SaakshinColors.forestGreen.withValues(alpha: 0.2)),
                ),
                child: Text(
                  '"${inspection.transcript}"',
                  style: const TextStyle(
                    fontStyle: FontStyle.italic,
                    fontSize: 13,
                    color: SaakshinColors.slateText,
                  ),
                ),
              ),
              const SizedBox(height: 10),
            ],
            Wrap(
              spacing: 16,
              runSpacing: 6,
              children: [
                _Kv('Issue', inspection.cropIssue),
                _Kv('Spray', inspection.sprayAdvised),
                _Kv('Harvest', '${inspection.estimatedHarvestDays} days'),
                _Kv('Yield', '${inspection.projectedYieldTonnes} t (${inspection.yieldGrade})'),
              ],
            ),
            if (hasPhoto) ...[
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: Image.file(
                  File(inspection.photoPath!),
                  height: 140,
                  width: double.infinity,
                  fit: BoxFit.cover,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Kv extends StatelessWidget {
  const _Kv(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return RichText(
      text: TextSpan(
        style: const TextStyle(fontSize: 13, color: SaakshinColors.slateText),
        children: [
          TextSpan(
            text: '$label: ',
            style: const TextStyle(fontWeight: FontWeight.w700, color: SaakshinColors.mutedText),
          ),
          TextSpan(text: value, style: const TextStyle(fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}
