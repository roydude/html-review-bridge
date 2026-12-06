import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const electronApp = path.join(desktopDir, 'node_modules/electron/dist/Electron.app');
const releaseDir = path.join(desktopDir, 'release');
const appName = 'HTML Review Bridge.app';
const outApp = path.join(releaseDir, appName);
const installDir = process.argv.includes('--system')
  ? '/Applications'
  : path.join(os.homedir(), 'Applications');
const installTarget = path.join(installDir, appName);

if (!existsSync(electronApp)) {
  throw new Error(`Electron.app not found at ${electronApp}. Run pnpm install first.`);
}

mkdirSync(releaseDir, { recursive: true });
rmSync(outApp, { recursive: true, force: true });

// Copy Electron.app preserving macOS frameworks & symlinks
execFileSync('ditto', [electronApp, outApp], { stdio: 'inherit' });

const resourcesDir = path.join(outApp, 'Contents/Resources');
rmSync(path.join(resourcesDir, 'default_app.asar'), { force: true });

const appDir = path.join(resourcesDir, 'app');
mkdirSync(appDir, { recursive: true });
execFileSync('ditto', [path.join(desktopDir, 'dist'), path.join(appDir, 'dist')], { stdio: 'inherit' });

writeFileSync(
  path.join(appDir, 'package.json'),
  JSON.stringify(
    {
      name: 'html-review-bridge',
      productName: 'HTML Review Bridge',
      version: '1.1.0',
      type: 'module',
      main: './dist/main/index.js'
    },
    null,
    2
  )
);

const iconSrc = path.join(desktopDir, 'build/icon.icns');
if (existsSync(iconSrc)) {
  copyFileSync(iconSrc, path.join(resourcesDir, 'icon.icns'));
  copyFileSync(iconSrc, path.join(resourcesDir, 'electron.icns'));
}

for (const trayFile of ['trayTemplate.png', 'trayTemplate@2x.png']) {
  const src = path.join(desktopDir, 'resources', trayFile);
  if (existsSync(src)) {
    copyFileSync(src, path.join(resourcesDir, trayFile));
  }
}

const extDistDir = path.resolve(desktopDir, '../extension/dist');
if (existsSync(extDistDir)) {
  const extOutDir = path.join(resourcesDir, 'extension');
  mkdirSync(extOutDir, { recursive: true });
  execFileSync('ditto', [extDistDir, extOutDir], { stdio: 'ignore' });
}

// Pre-compile native Apple Vision OCR helper so offline Korean/English OCR runs in <150ms
try {
  const ocrSrc = path.join(os.tmpdir(), 'hrb-vision-ocr-build.swift');
  const ocrOut = path.join(resourcesDir, 'hrb-vision-ocr');
  writeFileSync(
    ocrSrc,
    `import Foundation
import Vision
import AppKit
let args = CommandLine.arguments
guard args.count > 1 else { exit(0) }
let url = URL(fileURLWithPath: args[1])
guard let image = NSImage(contentsOf: url),
      let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { exit(0) }
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["ko-KR", "en-US"]
request.usesLanguageCorrection = true
let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
try? handler.perform([request])
let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
print(lines.joined(separator: " / "))
`,
    'utf8'
  );
  execFileSync('swiftc', ['-O', ocrSrc, '-o', ocrOut], { stdio: 'ignore' });
  console.log('Bundled pre-compiled Apple Vision OCR helper');
} catch {
  console.warn('Skipping pre-compiled OCR helper (swiftc unavailable)');
}

const plist = path.join(outApp, 'Contents/Info.plist');
const pb = '/usr/libexec/PlistBuddy';
const setPlist = (key, value) => {
  try {
    execFileSync(pb, ['-c', `Set :${key} "${value}"`, plist], { stdio: 'ignore' });
  } catch {
    execFileSync(pb, ['-c', `Add :${key} string "${value}"`, plist], { stdio: 'ignore' });
  }
};

setPlist('CFBundleName', 'HTML Review Bridge');
setPlist('CFBundleDisplayName', 'HTML Review Bridge');
setPlist('CFBundleIdentifier', 'com.htmlreviewbridge.app');
setPlist('CFBundleIconFile', 'icon.icns');
setPlist('CFBundleShortVersionString', '1.1.0');
setPlist('NSScreenCaptureUsageDescription', 'HTML Review Bridge needs Screen Recording permission to capture selected review areas and run offline local OCR.');

execFileSync('codesign', ['--force', '--deep', '--sign', '-', outApp], { stdio: 'inherit' });
console.log(`Packaged: ${outApp}`);

if (process.argv.includes('--install')) {
  mkdirSync(installDir, { recursive: true });
  rmSync(installTarget, { recursive: true, force: true });
  execFileSync('ditto', [outApp, installTarget], { stdio: 'inherit' });
  console.log(`Installed to: ${installTarget}`);
}
