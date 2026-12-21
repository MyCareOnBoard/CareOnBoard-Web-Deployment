import type { AddClientFormData, DocKey } from "../types/formData";

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Gemini / OCR often emits these when no value exists; treat as absent (leave field empty). */
export function isExtractedNoDataToken(v: unknown): boolean {
  if (v === undefined || v === null) return false;
  const t = String(v).trim();
  if (!t) return false;
  const compact = t.replace(/\s+/g, "").toLowerCase();
  if (compact === "n/a" || compact === "n.a." || compact === "n.a") return true;
  if (/^not\s+applicable$/i.test(t)) return true;
  return false;
}

/**
 * Authorization, admission, and SDR dates are civil dates on the server (`YYYY-MM-DD`).
 * Loaded API dates may be UTC midnight while picker/extracted dates are local midnight,
 * so read the matching calendar day without shifting across timezones.
 */
export function toCivilDate(d?: Date): string | undefined {
  if (!d || Number.isNaN(d.getTime())) return undefined;
  if (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  ) {
    return d.toISOString().slice(0, 10);
  }
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function buildValidatedLocalDate(year: number, month: number, day: number): Date | undefined {
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const d = new Date(year, month - 1, day);
  if (
    Number.isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return undefined;
  }
  return d;
}

/**
 * Parse ISO (`YYYY-MM-DD`), US (`M/D/YYYY`), or ISO-timestamp date strings from OCR/LLM output.
 * Pure calendar dates produce local midnight and reject calendar rollovers (e.g. `2026-02-31`, `02/30/2026`).
 */
export function parseIsoOrUsDate(raw: string | undefined): Date | undefined {
  if (!raw || !String(raw).trim()) return undefined;
  if (isExtractedNoDataToken(raw)) return undefined;
  const str = String(raw).trim();

  const isoYmd = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoYmd) {
    return buildValidatedLocalDate(Number(isoYmd[1]), Number(isoYmd[2]), Number(isoYmd[3]));
  }

  const usMdy = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (usMdy) {
    return buildValidatedLocalDate(Number(usMdy[3]), Number(usMdy[1]), Number(usMdy[2]));
  }

  const isoDateTimePrefix = str.match(/^(\d{4})-(\d{2})-(\d{2})[T\s]/);
  if (isoDateTimePrefix) {
    if (
      !buildValidatedLocalDate(
        Number(isoDateTimePrefix[1]),
        Number(isoDateTimePrefix[2]),
        Number(isoDateTimePrefix[3]),
      )
    ) {
      return undefined;
    }
  }

  const parsed = Date.parse(str);
  if (!Number.isNaN(parsed)) return new Date(parsed);
  return undefined;
}

/**
 * Populate Stage 3 document `issuedOnDate` / `expiryDate` from earliest start and latest end
 * on an attached document slot, skipping unattached slots and preventing inverted date ranges.
 */
export function applyDerivedDocDatesToSlot(
  docs: AddClientFormData["stage3"]["docs"],
  targetKey: DocKey,
  starts: Date[],
  ends: Date[],
  overwrite: boolean,
): AddClientFormData["stage3"]["docs"] {
  const validStarts = starts.filter((d) => Number.isFinite(d.getTime()));
  const validEnds = ends.filter((d) => Number.isFinite(d.getTime()));
  if (!validStarts.length && !validEnds.length) return docs;

  const derivedStart = validStarts.length
    ? new Date(Math.min(...validStarts.map((d) => d.getTime())))
    : undefined;
  const derivedEnd = validEnds.length
    ? new Date(Math.max(...validEnds.map((d) => d.getTime())))
    : undefined;

  return docs.map((doc) => {
    if (doc.key !== targetKey) return doc;
    if (!doc.file && !doc.files?.length && !doc.url) return doc;
    const existingIssued =
      doc.issuedOnDate && Number.isFinite(doc.issuedOnDate.getTime())
        ? doc.issuedOnDate
        : undefined;
    const existingExpiry =
      doc.expiryDate && Number.isFinite(doc.expiryDate.getTime())
        ? doc.expiryDate
        : undefined;
    const candidateIssued =
      overwrite || !existingIssued ? (derivedStart ?? existingIssued) : existingIssued;
    const candidateExpiry =
      overwrite || !existingExpiry ? (derivedEnd ?? existingExpiry) : existingExpiry;
    const candidateIssuedYmd = toCivilDate(candidateIssued);
    const candidateExpiryYmd = toCivilDate(candidateExpiry);
    if (candidateIssuedYmd && candidateExpiryYmd && candidateIssuedYmd > candidateExpiryYmd) {
      const existingExpiryYmd = toCivilDate(existingExpiry);
      const nextIssued =
        !existingExpiryYmd || candidateIssuedYmd <= existingExpiryYmd
          ? candidateIssued
          : existingIssued;
      return { ...doc, issuedOnDate: nextIssued };
    }
    return {
      ...doc,
      ...(candidateIssued ? { issuedOnDate: candidateIssued } : {}),
      ...(candidateExpiry ? { expiryDate: candidateExpiry } : {}),
    };
  });
}
