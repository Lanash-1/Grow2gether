const { existsSync } = require('node:fs');
const { join } = require('node:path');

// Adds to app.json what depends on the machine doing the build.
module.exports = ({ config }) => {
  // Android pushes need Firebase's config file. Without it the app still
  // builds and runs; it just cannot receive pushes.
  if (existsSync(join(__dirname, 'google-services.json'))) {
    config.android = { ...config.android, googleServicesFile: './google-services.json' };
  }
  return config;
};
