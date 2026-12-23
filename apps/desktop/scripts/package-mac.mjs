import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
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

if (!existsSync(electronApp) || !existsSync(path.join(electronApp, 'Contents/Info.plist')) || !existsSync(path.join(electronApp, 'Contents/Frameworks'))) {
  throw new Error(`Incomplete Electron.app at ${electronApp} (missing Info.plist or Frameworks). Reinstall dependencies or extract the Electron zip cleanly.`);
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
      version: '1.1.3',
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

// Pre-compile native CoreGraphics window bounds helper (zero Accessibility permission required)
try {
  const winSrc = path.join(os.tmpdir(), 'hrb-window-info-build.swift');
  const winOut = path.join(resourcesDir, 'hrb-window-info');
  writeFileSync(
    winSrc,
    `import Foundation
import CoreGraphics
let args = CommandLine.arguments
let cx = args.count > 1 ? Double(args[1]) ?? -1 : -1
let cy = args.count > 2 ? Double(args[2]) ?? -1 : -1
let skipOwners: Set<String> = ["HTML Review Bridge", "Window Server", "Dock", "Control Center", "SystemUIServer", "Spotlight", "Notification Center"]
let list = (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []
var fallback: (Double, Double, Double, Double, String)? = nil
for info in list {
  let layer = (info[kCGWindowLayer as String] as? Int) ?? 1
  if layer != 0 { continue }
  let owner = (info[kCGWindowOwnerName as String] as? String) ?? ""
  if owner.isEmpty || skipOwners.contains(owner) { continue }
  guard let b = info[kCGWindowBounds as String] as? [String: Any],
        let x = b["X"] as? Double, let y = b["Y"] as? Double,
        let w = b["Width"] as? Double, let h = b["Height"] as? Double,
        w >= 120, h >= 120 else { continue }
  let title = (info[kCGWindowName as String] as? String) ?? ""
  let label = title.isEmpty ? owner : "\\(owner) — \\(title)"
  if fallback == nil { fallback = (x, y, w, h, label) }
  if cx >= x && cx <= x + w && cy >= y && cy <= y + h {
    print("\\(Int(x)),\\(Int(y)),\\(Int(w)),\\(Int(h))|\\(label)")
    exit(0)
  }
}
if let f = fallback {
  print("\\(Int(f.0)),\\(Int(f.1)),\\(Int(f.2)),\\(Int(f.3))|\\(f.4)")
}
`,
    'utf8'
  );
  execFileSync('swiftc', ['-O', winSrc, '-o', winOut], { stdio: 'ignore' });
  console.log('Bundled pre-compiled CoreGraphics window-info helper');
} catch {
  console.warn('Skipping pre-compiled window-info helper (swiftc unavailable)');
}

const plist = path.join(outApp, 'Contents/Info.plist');
const pb = '/usr/libexec/PlistBuddy';
const setPlist = (key, value, targetPlist = plist) => {
  try {
    execFileSync(pb, ['-c', `Set :${key} "${value}"`, targetPlist], { stdio: 'ignore' });
  } catch {
    execFileSync(pb, ['-c', `Add :${key} string "${value}"`, targetPlist], { stdio: 'ignore' });
  }
};

// Rename main executable so Electron treats the bundle as packaged (app.isPackaged === true)
// and macOS attributes TCC permissions cleanly to HTML Review Bridge.
const macosDir = path.join(outApp, 'Contents/MacOS');
const oldExec = path.join(macosDir, 'Electron');
const newExec = path.join(macosDir, 'HTML Review Bridge');
if (existsSync(oldExec)) {
  renameSync(oldExec, newExec);
}

setPlist('CFBundleExecutable', 'HTML Review Bridge');
setPlist('CFBundleName', 'HTML Review Bridge');
setPlist('CFBundleDisplayName', 'HTML Review Bridge');
setPlist('CFBundleIdentifier', 'com.htmlreviewbridge.app');
setPlist('CFBundleIconFile', 'icon.icns');
setPlist('CFBundleShortVersionString', '1.1.3');
setPlist('NSAppleEventsUsageDescription', 'HTML Review Bridge reads the active browser tab title and URL when you capture a review area.');
setPlist('NSScreenCaptureUsageDescription', 'HTML Review Bridge needs Screen Recording permission to capture selected review areas and run offline local OCR.');

// List the app under Finder's "Open With" for HTML files without competing to be the default app.
execFileSync('plutil', [
  '-replace',
  'CFBundleDocumentTypes',
  '-json',
  JSON.stringify([
    {
      CFBundleTypeName: 'HTML Document',
      CFBundleTypeRole: 'Viewer',
      LSHandlerRank: 'Alternate',
      LSItemContentTypes: ['public.html']
    }
  ]),
  plist
]);

// Rename helper app bundles, executables, and bundle identifiers to match HTML Review Bridge
const helperSpecs = [
  ['Electron Helper', 'HTML Review Bridge Helper', 'com.htmlreviewbridge.app.helper'],
  ['Electron Helper (GPU)', 'HTML Review Bridge Helper (GPU)', 'com.htmlreviewbridge.app.helper.GPU'],
  ['Electron Helper (Plugin)', 'HTML Review Bridge Helper (Plugin)', 'com.htmlreviewbridge.app.helper.Plugin'],
  ['Electron Helper (Renderer)', 'HTML Review Bridge Helper (Renderer)', 'com.htmlreviewbridge.app.helper.Renderer']
];
const frameworksDir = path.join(outApp, 'Contents/Frameworks');
for (const [oldBase, newBase, helperId] of helperSpecs) {
  const oldBundle = path.join(frameworksDir, `${oldBase}.app`);
  const newBundle = path.join(frameworksDir, `${newBase}.app`);
  if (existsSync(oldBundle)) {
    renameSync(oldBundle, newBundle);
  }
  const oldHelperExec = path.join(newBundle, 'Contents/MacOS', oldBase);
  const newHelperExec = path.join(newBundle, 'Contents/MacOS', newBase);
  if (existsSync(oldHelperExec)) {
    renameSync(oldHelperExec, newHelperExec);
  }
  const helperPlist = path.join(newBundle, 'Contents/Info.plist');
  if (existsSync(helperPlist)) {
    setPlist('CFBundleExecutable', newBase, helperPlist);
    setPlist('CFBundleName', newBase, helperPlist);
    setPlist('CFBundleDisplayName', newBase, helperPlist);
    setPlist('CFBundleIdentifier', helperId, helperPlist);
  }
}

function resolveCodesignIdentity() {
  const explicit = process.env.MAC_CODESIGN_IDENTITY?.trim();
  if (explicit) return explicit;
  try {
    const out = execFileSync('security', ['find-identity', '-v', '-p', 'codesigning'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    });
    for (const pattern of [/Developer ID Application:[^"\n]+/, /HTML Review Bridge Dev/]) {
      const match = out.match(pattern);
      if (match?.[0]) return match[0].trim();
    }
  } catch {
    // Keychain unavailable (e.g. CI or sandbox) — fall back to ad-hoc
  }
  return '-';
}

// Strip stray extended attributes and sign inner-to-outer for clean macOS TCC validation
try {
  execFileSync('xattr', ['-cr', outApp], { stdio: 'ignore' });
} catch {
  // Ignore if xattr is unavailable
}

const signIdentity = resolveCodesignIdentity();
const signTarget = (target, deep = false) => {
  if (!existsSync(target)) return;
  const args = ['--force'];
  if (deep) args.push('--deep');
  args.push('--sign', signIdentity, target);
  execFileSync('codesign', args, { stdio: 'inherit' });
};

signTarget(path.join(resourcesDir, 'hrb-vision-ocr'));
signTarget(path.join(resourcesDir, 'hrb-window-info'));
for (const [, newBase] of helperSpecs) {
  signTarget(path.join(frameworksDir, `${newBase}.app`), true);
}
signTarget(path.join(frameworksDir, 'Electron Framework.framework'), true);
signTarget(outApp, true);
console.log(`Packaged: ${outApp} (codesign: ${signIdentity === '-' ? 'ad-hoc' : signIdentity})`);

if (process.argv.includes('--install')) {
  mkdirSync(installDir, { recursive: true });
  rmSync(installTarget, { recursive: true, force: true });
  execFileSync('ditto', [outApp, installTarget], { stdio: 'inherit' });
  console.log(`Installed to: ${installTarget}`);
}
