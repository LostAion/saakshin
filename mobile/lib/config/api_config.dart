/// Single source of truth for the Saakshin backend URL.
/// Defaults to 127.0.0.1:8000 for physical Android devices connected via:
///   adb reverse tcp:8000 tcp:8000
abstract final class ApiConfig {
  static const String baseUrl = String.fromEnvironment(
    'SAAKSHIN_API_URL',
    defaultValue: 'http://127.0.0.1:8000',
  );

  static const Duration timeout = Duration(seconds: 20);
}
