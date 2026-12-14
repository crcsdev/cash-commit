// O stoic-kit mora dentro do repo (packages/stoic-kit, ligado por
// "file:./packages/stoic-kit" no package.json) para o CI/deploy
// conseguir buildar sem o repo STOIC vizinho. A fonte da verdade do
// kit e o repo STOIC; "npm run sync:stoic-kit" atualiza esta copia.
// O watchFolder garante que o Metro acompanhe os arquivos do kit.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const kitRoot = path.resolve(projectRoot, "packages/stoic-kit");

const config = getDefaultConfig(projectRoot);
config.watchFolders = [kitRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(kitRoot, "node_modules"),
];

module.exports = config;
