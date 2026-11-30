import 'package:flutter/material.dart';
import '../theme/saakshin_theme.dart';

class MrlBadge extends StatelessWidget {
  const MrlBadge({super.key, required this.risk, this.compact = false});

  final String risk;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final lower = risk.toLowerCase();
    final Color bg;
    final Color fg;
    final IconData icon;

    if (lower == 'high') {
      bg = SaakshinColors.riskHighBg;
      fg = SaakshinColors.riskHighFg;
      icon = Icons.warning_rounded;
    } else if (lower == 'medium') {
      bg = SaakshinColors.riskMediumBg;
      fg = SaakshinColors.riskMediumFg;
      icon = Icons.info_outline_rounded;
    } else {
      bg = SaakshinColors.riskLowBg;
      fg = SaakshinColors.riskLowFg;
      icon = Icons.verified_rounded;
    }

    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 8 : 10,
        vertical: compact ? 4 : 6,
      ),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: fg.withValues(alpha: 0.35)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: compact ? 14 : 16, color: fg),
          const SizedBox(width: 4),
          Text(
            'MRL: $risk',
            style: TextStyle(
              color: fg,
              fontWeight: FontWeight.w700,
              fontSize: compact ? 11 : 12,
            ),
          ),
        ],
      ),
    );
  }
}
