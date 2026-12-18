import { execFile } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface LocalOcrResult {
  text: string;
  engine: 'macos-vision' | 'windows-ocr' | 'none';
  confidence: number | null;
}

const MACOS_SWIFT_OCR = `
import Foundation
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
let observations = request.results ?? []
let lines = observations.compactMap { $0.topCandidates(1).first?.string }
print(lines.joined(separator: " / "))
`;

let macOcrBinaryPromise: Promise<string | null> | null = null;

async function ensureMacOcrBinary(): Promise<string | null> {
  const bundled = path.join(process.resourcesPath ?? '', 'hrb-vision-ocr');
  if (bundled && existsSync(bundled)) return bundled;

  const cachedBin = path.join(os.tmpdir(), 'hrb-vision-ocr-v1');
  if (existsSync(cachedBin)) return cachedBin;

  if (!macOcrBinaryPromise) {
    macOcrBinaryPromise = (async () => {
      try {
        const srcPath = path.join(os.tmpdir(), 'hrb-vision-ocr-v1.swift');
        writeFileSync(srcPath, MACOS_SWIFT_OCR, 'utf8');
        await execFileAsync('swiftc', ['-O', srcPath, '-o', cachedBin], { timeout: 20000 });
        return existsSync(cachedBin) ? cachedBin : null;
      } catch {
        return null;
      }
    })();
  }
  return macOcrBinaryPromise;
}

/**
 * Runs 100% offline OS-native OCR on a cropped PNG capture.
 * Never sends image data to any external server.
 */
export async function runLocalOcr(
  pngFilePath: string,
  // Vision's first recognition can take several seconds to initialize offline language models.
  timeoutMs = process.platform === 'darwin' ? 30_000 : 4_000
): Promise<LocalOcrResult> {
  if (process.platform === 'darwin') {
    try {
      const bin = await ensureMacOcrBinary();
      const { stdout } = bin
        ? await execFileAsync(bin, [pngFilePath], { timeout: timeoutMs, maxBuffer: 256 * 1024 })
        : await execFileAsync('swift', ['-e', MACOS_SWIFT_OCR, pngFilePath], {
            timeout: Math.max(timeoutMs, 8000),
            maxBuffer: 256 * 1024
          });
      const text = stdout.replace(/\s+/g, ' ').trim().slice(0, 200);
      return { text, engine: 'macos-vision', confidence: text ? 0.9 : null };
    } catch {
      return { text: '', engine: 'none', confidence: null };
    }
  }

  if (process.platform === 'win32') {
    const psScript = `
      Add-Type -AssemblyName System.Runtime.WindowsRuntime
      $path = '${pngFilePath.replace(/'/g, "''")}'
      $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
      function Await($op, $type) { $asTask.MakeGenericMethod($type).Invoke($null, @($op)).GetAwaiter().GetResult() }
      [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime] | Out-Null
      [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null
      [Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType=WindowsRuntime] | Out-Null
      $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
      $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
      $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
      $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
      $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
      if ($engine) {
        $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
        Write-Output $result.Text
      }
    `;
    try {
      const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript], {
        timeout: timeoutMs,
        maxBuffer: 256 * 1024
      });
      const text = stdout.replace(/\s+/g, ' ').trim().slice(0, 200);
      return { text, engine: 'windows-ocr', confidence: text ? 0.85 : null };
    } catch {
      return { text: '', engine: 'none', confidence: null };
    }
  }

  return { text: '', engine: 'none', confidence: null };
}
