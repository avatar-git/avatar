import { jsPDF } from 'jspdf';

export interface ValidationReportData {
  avatarId: string;
  createdAt?: string;
  meshStats: {
    vertices: number;
    triangles: number;
    blendshapes: number;
  };
  /** Map of target platform to pass/fail (e.g. { "ARKit": true, "MetaHuman": false }) */
  compatibility: Record<string, boolean>;
  /** Base64-encoded data URL for an avatar screenshot */
  screenshotDataUrl?: string;
}

const PAGE_MARGIN = 20;
const BRAND_COLOR: [number, number, number] = [139, 92, 246]; // #8B5CF6

/**
 * Generates a PDF validation report for an avatar export.
 *
 * Includes mesh statistics, a compatibility matrix, and an optional screenshot.
 */
export async function generateValidationPDF(
  report: ValidationReportData,
): Promise<Blob> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc = new jsPDF() as any;
  let y = PAGE_MARGIN;

  // --- Header ---
  doc.setFontSize(24);
  doc.setTextColor(...BRAND_COLOR);
  doc.text('Morphaze Avatar Validation Report', PAGE_MARGIN, y + 10);
  y += 20;

  doc.setFontSize(10);
  doc.setTextColor(120, 120, 120);
  doc.text(`Avatar ID: ${report.avatarId}`, PAGE_MARGIN, y);
  y += 6;
  doc.text(
    `Generated: ${report.createdAt ?? new Date().toISOString()}`,
    PAGE_MARGIN,
    y,
  );
  y += 12;

  // --- Mesh Statistics ---
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text('Mesh Statistics', PAGE_MARGIN, y);
  y += 8;

  doc.setFontSize(11);
  const stats = report.meshStats;
  const statsRows: [string, string][] = [
    ['Vertices', stats.vertices.toLocaleString()],
    ['Triangles', stats.triangles.toLocaleString()],
    ['Blend Shapes', stats.blendshapes.toLocaleString()],
  ];

  for (const [label, value] of statsRows) {
    doc.setTextColor(80, 80, 80);
    doc.text(`${label}:`, PAGE_MARGIN + 4, y);
    doc.setTextColor(0, 0, 0);
    doc.text(value, PAGE_MARGIN + 60, y);
    y += 7;
  }
  y += 6;

  // --- Compatibility Matrix ---
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text('Compatibility', PAGE_MARGIN, y);
  y += 8;

  doc.setFontSize(11);
  for (const [platform, passed] of Object.entries(report.compatibility)) {
    const icon = passed ? '\u2713' : '\u2717';
    doc.setTextColor(passed ? 34 : 220, passed ? 139 : 38, passed ? 34 : 38);
    doc.text(icon, PAGE_MARGIN + 4, y);
    doc.setTextColor(60, 60, 60);
    doc.text(platform, PAGE_MARGIN + 14, y);
    y += 7;
  }
  y += 6;

  // --- Screenshot ---
  if (report.screenshotDataUrl) {
    if (y > 200) {
      doc.addPage();
      y = PAGE_MARGIN;
    }
    doc.setFontSize(16);
    doc.setTextColor(0, 0, 0);
    doc.text('Preview', PAGE_MARGIN, y);
    y += 6;

    try {
      doc.addImage(report.screenshotDataUrl, 'PNG', PAGE_MARGIN, y, 80, 80);
    } catch {
      doc.setFontSize(10);
      doc.setTextColor(180, 0, 0);
      doc.text('(screenshot could not be embedded)', PAGE_MARGIN, y + 10);
    }
  }

  return doc.output('blob');
}
