/**
 * The report as a one-page PDF (PRD FR-21): organization, period, totals against the previous
 * period, and the traffic chart. It holds counts only, no personal data.
 */
import {
  PDFDocument,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

import type { Report } from "./reports.service";

const INK = rgb(0.06, 0.09, 0.16);
const MUTED = rgb(0.39, 0.45, 0.55);
const PRIMARY = rgb(0.15, 0.39, 0.92);
const LINE = rgb(0.89, 0.91, 0.94);

/** The standard fonts cover Latin-1 only: anything else (an Urdu organization name) prints as "?". */
const latin1 = (s: string) => Array.from(s, (c) => (inLatin1(c.codePointAt(0) ?? 0) ? c : '?')).join('');
const inLatin1 = (n: number) => (n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff);

const RANGE_TITLE = {
  daily: "Daily report",
  weekly: "Weekly report",
  monthly: "Monthly report",
} as const;

export async function reportPdf(
  report: Report,
  orgName: string,
  timeZone: string,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${RANGE_TITLE[report.range]} - ${latin1(orgName)}`);
  doc.setProducer("VisitorPro");
  doc.setCreator("VisitorPro");
  const page = doc.addPage([595.28, 841.89]); // A4
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const left = 48;
  const width = page.getWidth() - left * 2;
  let y = page.getHeight() - 64;

  const write = (
    s: string,
    x: number,
    size: number,
    font: PDFFont,
    color = INK,
  ) => page.drawText(latin1(s), { x, y, size, font, color });
  const date = (iso: string, withTime = false) =>
    new Date(iso).toLocaleString("en-GB", {
      timeZone,
      day: "numeric",
      month: "short",
      year: "numeric",
      ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    });

  write("VisitorPro", left, 11, bold, PRIMARY);
  y -= 28;
  write(RANGE_TITLE[report.range], left, 22, bold);
  y -= 20;
  write(orgName, left, 12, regular, MUTED);
  y -= 16;
  // "to" is exclusive: the last day shown is the one before it (daily runs up to now).
  const lastDay =
    report.range === "daily"
      ? report.to
      : new Date(Date.parse(report.to) - 1).toISOString();
  write(
    report.range === "daily"
      ? date(report.from)
      : `${date(report.from)} to ${date(lastDay)}`,
    left,
    12,
    regular,
    MUTED,
  );

  y -= 40;
  const cells: [string, keyof Report["totals"]][] = [
    ["Visitors", "visitors"],
    ["Checked in", "checkedIn"],
    ["Checked out", "checkedOut"],
    ["Pending requests", "pending"],
  ];
  const cellWidth = width / cells.length;
  for (const [i, [label, key]] of cells.entries()) {
    const x = left + i * cellWidth;
    page.drawRectangle({
      x,
      y: y - 56,
      width: cellWidth - 8,
      height: 72,
      borderColor: LINE,
      borderWidth: 1,
    });
    page.drawText(String(report.totals[key]), {
      x: x + 12,
      y: y - 12,
      size: 24,
      font: bold,
      color: INK,
    });
    page.drawText(label, {
      x: x + 12,
      y: y - 30,
      size: 10,
      font: regular,
      color: MUTED,
    });
    page.drawText(`Previous: ${report.previous[key]}`, {
      x: x + 12,
      y: y - 46,
      size: 9,
      font: regular,
      color: MUTED,
    });
  }

  y -= 110;
  write("Check-ins over the period", left, 13, bold);
  y -= 20;
  drawChart(
    page,
    report.traffic,
    { x: left, y: y - 220, width, height: 220 },
    regular,
  );

  page.drawText(
    latin1(`Generated ${date(new Date().toISOString(), true)} (${timeZone})`),
    { x: left, y: 40, size: 9, font: regular, color: MUTED },
  );
  return doc.save();
}

function drawChart(
  page: PDFPage,
  traffic: Report["traffic"],
  box: { x: number; y: number; width: number; height: number },
  font: PDFFont,
) {
  const max = Math.max(1, ...traffic.map((t) => t.count));
  const labelSpace = 18;
  const plotHeight = box.height - labelSpace - 14;
  const slot = box.width / Math.max(1, traffic.length);
  const barWidth = Math.min(36, slot * 0.6);
  page.drawLine({
    start: { x: box.x, y: box.y + labelSpace },
    end: { x: box.x + box.width, y: box.y + labelSpace },
    thickness: 1,
    color: LINE,
  });
  for (const [i, t] of traffic.entries()) {
    const cx = box.x + slot * i + slot / 2;
    const h = (t.count / max) * plotHeight;
    if (h > 0)
      page.drawRectangle({
        x: cx - barWidth / 2,
        y: box.y + labelSpace,
        width: barWidth,
        height: h,
        color: PRIMARY,
      });
    const count = String(t.count);
    page.drawText(count, {
      x: cx - font.widthOfTextAtSize(count, 9) / 2,
      y: box.y + labelSpace + h + 4,
      size: 9,
      font,
      color: INK,
    });
    const label = latin1(t.label);
    page.drawText(label, {
      x: cx - font.widthOfTextAtSize(label, 9) / 2,
      y: box.y + 4,
      size: 9,
      font,
      color: MUTED,
    });
  }
}
