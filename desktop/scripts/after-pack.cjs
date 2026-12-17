// electron-builder afterPack hook. Without an Apple Developer certificate
// the Mac app isn't signed, and Apple Silicon Macs refuse to run code with no
// signature at all ("is damaged"). An ad-hoc signature fixes that; users
// still confirm the first launch (right-click → Öppna), as for any app from
// an unidentified developer. Replace with real signing (mac.identity) later.
const { execFileSync } = require("node:child_process");
const path = require("node:path");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "darwin") return;
  const appPath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", appPath], { stdio: "inherit" });
  execFileSync("codesign", ["--verify", "--deep", "--strict", appPath], { stdio: "inherit" });
};
