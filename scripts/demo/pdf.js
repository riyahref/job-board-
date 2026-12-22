/** A one-page PDF with the given lines as real, extractable text. "# " starts a name and "## " a bold heading. */
const FONTS = [['## ', '/F2 11 Tf'], ['# ', '/F2 18 Tf'], ['', '/F1 10 Tf']];

module.exports = (text) => {
  const escape = (s) => s.replace(/[\\()]/g, '\\$&');
  const content = `BT 14 TL 40 800 Td ${text
    .split('\n')
    .map((line) => {
      const [mark, font] = FONTS.find(([m]) => line.startsWith(m));
      return `${font} (${escape(line.slice(mark.length))}) Tj T*`;
    })
    .join(' ')} ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
};
