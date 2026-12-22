import React, { useState } from 'react';
import { fileSize } from '../../services/format';
import { Icon } from './Icon';

const MAX_FILE = 5 * 1024 * 1024;

export const pdfProblem = (file: File | null) => {
  if (!file) return '';
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return 'Only PDF files can be uploaded.';
  return file.size > MAX_FILE ? 'This file is larger than 5 MB.' : '';
};

/** The label makes the whole area open the file picker. The input itself takes the keyboard focus. */
export const PdfDropzone: React.FC<{ file: File | null; onChoose: (file: File | null) => void }> = ({ file, onChoose }) => {
  const [isOver, setIsOver] = useState(false);
  return (
    <label
      className={`dropzone ${isOver ? 'is-over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setIsOver(true); }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(e) => { e.preventDefault(); setIsOver(false); onChoose(e.dataTransfer.files[0] || null); }}
    >
      <Icon name="upload" size={22} />
      <span className="wrap-anywhere">{file ? file.name : 'Choose a file or drop it here'}</span>
      <span className="muted small">{file ? fileSize(file.size) : 'PDF, up to 5 MB'}</span>
      <input
        key={file ? 'chosen' : 'empty'} className="sr-only" type="file" aria-label="PDF resume" accept="application/pdf"
        onChange={(e) => onChoose(e.target.files?.[0] || null)}
      />
    </label>
  );
};
