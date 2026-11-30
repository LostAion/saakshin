import 'package:flutter/material.dart';

/// Sunlight-readable outdoor palette for field agronomists and procurement managers.
abstract final class SaakshinColors {
  static const Color forestGreen = Color(0xFF14532D);
  static const Color forestGreenLight = Color(0xFF166534);
  static const Color mintSurface = Color(0xFFF0FDF4);
  static const Color background = Color(0xFFF8FAFC);
  static const Color cardWhite = Color(0xFFFFFFFF);
  static const Color slateText = Color(0xFF0F172A);
  static const Color mutedText = Color(0xFF475569);
  static const Color border = Color(0xFFE2E8F0);

  // Risk & Alert Badges
  static const Color riskLowBg = Color(0xFFDCFCE7);
  static const Color riskLowFg = Color(0xFF166534);
  static const Color riskMediumBg = Color(0xFFFEF3C7);
  static const Color riskMediumFg = Color(0xFFB45309);
  static const Color riskHighBg = Color(0xFFFEE2E2);
  static const Color riskHighFg = Color(0xFFB91C1C);

  static const Color amberBannerBg = Color(0xFFFFFBEB);
  static const Color amberBannerBorder = Color(0xFFF59E0B);
  static const Color uncertainYellow = Color(0xFFFEF9C3);
}

ThemeData buildSaakshinTheme() {
  return ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(
      seedColor: SaakshinColors.forestGreen,
      primary: SaakshinColors.forestGreen,
      surface: SaakshinColors.background,
    ),
    scaffoldBackgroundColor: SaakshinColors.background,
    appBarTheme: const AppBarTheme(
      backgroundColor: SaakshinColors.forestGreen,
      foregroundColor: Colors.white,
      elevation: 0,
      centerTitle: false,
    ),
    cardTheme: CardThemeData(
      color: SaakshinColors.cardWhite,
      elevation: 1,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: const BorderSide(color: SaakshinColors.border),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: SaakshinColors.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: SaakshinColors.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: SaakshinColors.forestGreen, width: 2),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
    ),
  );
}
