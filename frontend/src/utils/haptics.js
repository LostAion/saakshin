// Safe haptic vibration helpers for mobile PWAs (Android Chrome / supported browsers)

function pulse(pattern) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported environments
  }
}

export const haptics = {
  tap: () => pulse(12),
  pop: () => pulse([14, 28, 18]),
  success: () => pulse([18, 36, 22, 36, 42]),
  warn: () => pulse([45, 30, 45]),
  recordStart: () => pulse([22, 20, 22]),
};
