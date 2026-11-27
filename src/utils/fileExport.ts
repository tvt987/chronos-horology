/**
 * Triggers a clean client-side download preserving UTF-8 BOM for spreadsheets & dossiers.
 */
export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const withBom = content.startsWith('\uFEFF') ? content : `\uFEFF${content}`;
  const blob = new Blob([withBom], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
