const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Doar pentru varianta web, folosită la teste: SQLite rulează ca WebAssembly și cere pagini izolate.
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};

module.exports = config;
