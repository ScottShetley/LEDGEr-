/**
 * Zero-dependency JPEG EXIF metadata extractor (GPS coordinates & capture timestamp).
 * Reads directly from raw File/Blob bytes before client-side canvas compression strips EXIF.
 */

export interface PhotoExifData {
  lat?: number;
  lon?: number;
  timestamp?: number;
}

function readAscii(view: DataView, start: number, length: number): string {
  let out = '';
  const end = Math.min(view.byteLength, start + length);
  for (let i = start; i < end; i++) {
    const code = view.getUint8(i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

function readRational(view: DataView, offset: number, littleEndian: boolean): number | null {
  if (offset < 0 || offset + 8 > view.byteLength) return null;
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  if (den === 0) return null;
  return num / den;
}

function parseExifDateString(str: string): number | undefined {
  // Standard EXIF format: "YYYY:MM:DD HH:MM:SS"
  const match = str.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!match) return undefined;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  const hour = parseInt(match[4], 10);
  const minute = parseInt(match[5], 10);
  const second = parseInt(match[6], 10);
  const date = new Date(year, month, day, hour, minute, second);
  const ms = date.getTime();
  if (isNaN(ms) || year < 2000 || year > 2100) return undefined;
  return ms;
}

function readGpsDms(
  view: DataView,
  tiffStart: number,
  valueOffset: number,
  littleEndian: boolean
): number | null {
  const absOffset = tiffStart + valueOffset;
  if (absOffset < 0 || absOffset + 24 > view.byteLength) return null;
  const deg = readRational(view, absOffset, littleEndian);
  const min = readRational(view, absOffset + 8, littleEndian);
  const sec = readRational(view, absOffset + 16, littleEndian);
  if (deg === null || min === null || sec === null) return null;
  const decimal = deg + min / 60 + sec / 3600;
  if (!isFinite(decimal)) return null;
  return decimal;
}

function parseTiffExif(view: DataView, tiffStart: number): PhotoExifData {
  const result: PhotoExifData = {};
  if (tiffStart + 8 > view.byteLength) return result;

  const byteOrder = view.getUint16(tiffStart, false);
  let littleEndian: boolean;
  if (byteOrder === 0x4949) {
    littleEndian = true; // 'II'
  } else if (byteOrder === 0x4d4d) {
    littleEndian = false; // 'MM'
  } else {
    return result;
  }

  if (view.getUint16(tiffStart + 2, littleEndian) !== 0x002a) {
    return result;
  }

  const ifd0Offset = view.getUint32(tiffStart + 4, littleEndian);
  const ifd0Abs = tiffStart + ifd0Offset;
  if (ifd0Abs + 2 > view.byteLength) return result;

  let exifIfdOffset: number | null = null;
  let gpsIfdOffset: number | null = null;
  let ifd0DateStr: string | null = null;

  const ifd0Entries = view.getUint16(ifd0Abs, littleEndian);
  for (let i = 0; i < ifd0Entries; i++) {
    const entryOffset = ifd0Abs + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const count = view.getUint32(entryOffset + 4, littleEndian);
    const valueOrOffset = view.getUint32(entryOffset + 8, littleEndian);

    if (tag === 0x8769) {
      exifIfdOffset = valueOrOffset;
    } else if (tag === 0x8825) {
      gpsIfdOffset = valueOrOffset;
    } else if (tag === 0x0132 && count >= 19) {
      ifd0DateStr = readAscii(view, tiffStart + valueOrOffset, count);
    }
  }

  // Read Exif SubIFD for DateTimeOriginal (0x9003) / DateTimeDigitized (0x9004)
  if (exifIfdOffset !== null) {
    const exifAbs = tiffStart + exifIfdOffset;
    if (exifAbs + 2 <= view.byteLength) {
      const entries = view.getUint16(exifAbs, littleEndian);
      let dateOriginal: string | null = null;
      let dateDigitized: string | null = null;

      for (let i = 0; i < entries; i++) {
        const entryOffset = exifAbs + 2 + i * 12;
        if (entryOffset + 12 > view.byteLength) break;
        const tag = view.getUint16(entryOffset, littleEndian);
        const count = view.getUint32(entryOffset + 4, littleEndian);
        const valueOrOffset = view.getUint32(entryOffset + 8, littleEndian);

        if (tag === 0x9003 && count >= 19) {
          dateOriginal = readAscii(view, tiffStart + valueOrOffset, count);
        } else if (tag === 0x9004 && count >= 19) {
          dateDigitized = readAscii(view, tiffStart + valueOrOffset, count);
        }
      }

      const bestDateStr = dateOriginal || dateDigitized || ifd0DateStr;
      if (bestDateStr) {
        result.timestamp = parseExifDateString(bestDateStr);
      }
    }
  } else if (ifd0DateStr) {
    result.timestamp = parseExifDateString(ifd0DateStr);
  }

  // Read GPS SubIFD for Latitude & Longitude
  if (gpsIfdOffset !== null) {
    const gpsAbs = tiffStart + gpsIfdOffset;
    if (gpsAbs + 2 <= view.byteLength) {
      const entries = view.getUint16(gpsAbs, littleEndian);
      let latRef: string | null = null;
      let lonRef: string | null = null;
      let latVal: number | null = null;
      let lonVal: number | null = null;

      for (let i = 0; i < entries; i++) {
        const entryOffset = gpsAbs + 2 + i * 12;
        if (entryOffset + 12 > view.byteLength) break;
        const tag = view.getUint16(entryOffset, littleEndian);
        const count = view.getUint32(entryOffset + 4, littleEndian);

        if (tag === 0x0001) {
          // GPSLatitudeRef ('N' or 'S') stored inline in bytes 8..11
          latRef = readAscii(view, entryOffset + 8, Math.min(count, 4)).toUpperCase();
        } else if (tag === 0x0002 && count === 3) {
          const valOffset = view.getUint32(entryOffset + 8, littleEndian);
          latVal = readGpsDms(view, tiffStart, valOffset, littleEndian);
        } else if (tag === 0x0003) {
          // GPSLongitudeRef ('E' or 'W') stored inline in bytes 8..11
          lonRef = readAscii(view, entryOffset + 8, Math.min(count, 4)).toUpperCase();
        } else if (tag === 0x0004 && count === 3) {
          const valOffset = view.getUint32(entryOffset + 8, littleEndian);
          lonVal = readGpsDms(view, tiffStart, valOffset, littleEndian);
        }
      }

      if (latVal !== null && lonVal !== null) {
        let finalLat = latRef === 'S' ? -Math.abs(latVal) : Math.abs(latVal);
        let finalLon = lonRef === 'W' ? -Math.abs(lonVal) : Math.abs(lonVal);

        // Guard against invalid or (0, 0) null-island GPS metadata
        if (
          finalLat >= -90 &&
          finalLat <= 90 &&
          finalLon >= -180 &&
          finalLon <= 180 &&
          !(Math.abs(finalLat) < 0.0001 && Math.abs(finalLon) < 0.0001)
        ) {
          result.lat = Number(finalLat.toFixed(6));
          result.lon = Number(finalLon.toFixed(6));
        }
      }
    }
  }

  return result;
}

/**
 * Extracts GPS coordinates and original capture timestamp from a JPEG photo File/Blob.
 * Returns an empty object if the file is not a JPEG or contains no EXIF metadata.
 */
export async function extractPhotoExif(file: File | Blob): Promise<PhotoExifData> {
  try {
    // Only need the first 256 KB where JPEG APP1 EXIF segments reside
    const slice = file.slice(0, 262144);
    const buffer = await slice.arrayBuffer();
    const view = new DataView(buffer);

    if (view.byteLength < 12) return {};
    // Verify JPEG SOI marker (0xFFD8)
    if (view.getUint16(0, false) !== 0xffd8) {
      return {};
    }

    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;

      // Start of Scan (0xFFDA) or End of Image (0xFFD9) — EXIF is always before SOS
      if (marker === 0xffda || marker === 0xffd9) {
        break;
      }

      // Skip padding 0xFF bytes or standalone markers
      if ((marker & 0xff00) !== 0xff00) {
        break;
      }

      if (offset + 2 > view.byteLength) break;
      const segmentLength = view.getUint16(offset, false);
      if (segmentLength < 2) break;

      // APP1 marker (0xFFE1) carries Exif\0\0
      if (marker === 0xffe1 && offset + 8 <= view.byteLength) {
        const header = readAscii(view, offset + 2, 6);
        if (header === 'Exif') {
          const tiffStart = offset + 8;
          return parseTiffExif(view, tiffStart);
        }
      }

      offset += segmentLength;
    }

    return {};
  } catch {
    return {};
  }
}
