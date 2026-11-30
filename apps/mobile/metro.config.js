// The app lives outside the pnpm workspace but uses the shared rules straight from their source.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const sharedSrc = path.resolve(projectRoot, "../../packages/shared/src");

const config = getDefaultConfig(projectRoot);
config.watchFolders = [sharedSrc];

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "@biometric/shared") {
    return { type: "sourceFile", filePath: path.join(sharedSrc, "index.ts") };
  }
  if (context.originModulePath.startsWith(sharedSrc)) {
    // Shared files import each other as "./x.js" or "./x.ts"; only the .ts file exists.
    if (moduleName.startsWith(".")) {
      return context.resolveRequest(context, moduleName.replace(/\.(js|ts)$/, ""), platform);
    }
    // Their packages (zod) come from this app, not from the pnpm install at the repository root.
    return context.resolveRequest(
      { ...context, originModulePath: path.join(projectRoot, "package.json") },
      moduleName,
      platform
    );
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
