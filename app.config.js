const { existsSync } = require('node:fs');
const { join } = require('node:path');

// Adds to app.json what depends on the machine doing the build.
module.exports = ({ config }) => {
  // Android pushes need Firebase's config file. Without it the app still
  // builds and runs; it just cannot receive pushes.
  if (existsSync(join(__dirname, 'google-services.json'))) {
    config.android = { ...config.android, googleServicesFile: './google-services.json' };
  }
  // A web build for a host that serves the app under a path of its site
  // (GitHub Pages: /<repository name>) names that path here.
  if (process.env.EXPO_WEB_BASE_PATH) {
    config.experiments = { ...config.experiments, baseUrl: process.env.EXPO_WEB_BASE_PATH };
  }
  return config;
};
