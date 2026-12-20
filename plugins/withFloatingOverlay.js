const { withAndroidManifest } = require('expo/config-plugins');

const REQUIRED_PERMISSIONS = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.POST_NOTIFICATIONS',
];

function ensurePermissions(manifest) {
  if (!Array.isArray(manifest['uses-permission'])) {
    manifest['uses-permission'] = [];
  }
  const existing = new Set(
    manifest['uses-permission'].map((entry) => entry.$ && entry.$['android:name'])
  );
  REQUIRED_PERMISSIONS.forEach((perm) => {
    if (!existing.has(perm)) {
      manifest['uses-permission'].push({
        $: { 'android:name': perm },
      });
    }
  });
}

module.exports = function withFloatingOverlay(config) {
  return withAndroidManifest(config, (modConfig) => {
    ensurePermissions(modConfig.modResults.manifest);
    return modConfig;
  });
};
