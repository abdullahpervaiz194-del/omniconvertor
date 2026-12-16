import jsPDF from 'jspdf';
import autoTable, { type CellInput, type Styles } from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { Document, Paragraph, TextRun, HeadingLevel, Packer } from 'docx';
import * as pdfjsLib from 'pdfjs-dist';

// Configure pdfjs worker
try {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version || '4.10.38'}/pdf.worker.min.mjs`;
} catch (e) {
  console.warn('PDF.js worker initialization:', e);
}

/**
 * 1. PDF to Word (.docx) conversion
 */
export async function convertPdfToDocx(
  pdfFile: File,
  onProgress?: (percent: number, message: string) => void
): Promise<Blob> {
  onProgress?.(10, 'Loading PDF document...');
  const arrayBuffer = await pdfFile.arrayBuffer();

  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;

  onProgress?.(25, `Analyzing ${numPages} PDF page${numPages > 1 ? 's' : ''}...`);

  const docxSectionsChildren: any[] = [];

  // Add document header
  docxSectionsChildren.push(
    new Paragraph({
      text: pdfFile.name.replace(/\.[^/.]+$/, ''),
      heading: HeadingLevel.TITLE,
      spacing: { after: 300 }
    })
  );

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const percent = Math.round(25 + (pageNum / numPages) * 50);
    onProgress?.(percent, `Extracting text and structure from page ${pageNum} of ${numPages}...`);

    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();

    const items = textContent.items as Array<{ str: string; transform: number[]; hasEOL?: boolean }>;

    if (items.length === 0) {
      docxSectionsChildren.push(
        new Paragraph({
          children: [new TextRun({ text: `[Page ${pageNum} - Image / Non-text content]`, italics: true, color: '888888' })],
          spacing: { after: 200 }
        })
      );
    } else {
      let currentLine: string[] = [];
      let lastY: number | null = null;

      for (const item of items) {
        const itemY = item.transform[5];
        if (lastY !== null && Math.abs(itemY - lastY) > 6) {
          if (currentLine.length > 0) {
            const lineText = currentLine.join(' ').trim();
            if (lineText) {
              const isHeading = lineText.length < 50 && (lineText === lineText.toUpperCase() || lineText.endsWith(':'));
              docxSectionsChildren.push(
                new Paragraph({
                  children: [new TextRun({ text: lineText, bold: isHeading })],
                  heading: isHeading ? HeadingLevel.HEADING_2 : undefined,
                  spacing: { after: isHeading ? 180 : 120 }
                })
              );
            }
            currentLine = [];
          }
        }
        currentLine.push(item.str);
        lastY = itemY;
      }

      if (currentLine.length > 0) {
        const lineText = currentLine.join(' ').trim();
        if (lineText) {
          docxSectionsChildren.push(
            new Paragraph({
              children: [new TextRun({ text: lineText })],
              spacing: { after: 120 }
            })
          );
        }
      }
    }

    if (pageNum < numPages) {
      docxSectionsChildren.push(
        new Paragraph({
          children: [new TextRun({ text: '', break: 1 })],
          pageBreakBefore: true
        })
      );
    }
  }

  onProgress?.(85, 'Building Word (.docx) document structure...');

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: docxSectionsChildren
      }
    ]
  });

  onProgress?.(95, 'Compiling DOCX binary package...');
  const docxBlob = await Packer.toBlob(doc);
  onProgress?.(100, 'Word document ready!');
  return docxBlob;
}

/**
 * 2. Word (.docx) to PDF conversion
 */
export async function convertDocxToPdf(
  docxFile: File,
  onProgress?: (percent: number, message: string) => void
): Promise<Blob> {
  onProgress?.(15, 'Parsing Word document structure...');
  const arrayBuffer = await docxFile.arrayBuffer();

  const mammothResult = await mammoth.convertToHtml({ arrayBuffer });
  const htmlContent = mammothResult.value;

  onProgress?.(45, 'Formatting PDF typography and layout...');

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4'
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 40;
  const maxWidth = pageWidth - margin * 2;

  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = htmlContent;

  let cursorY = margin + 20;

  // Title
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.setTextColor(20, 20, 20);
  pdf.text(docxFile.name.replace(/\.[^/.]+$/, ''), margin, cursorY);
  cursorY += 25;

  pdf.setDrawColor(220, 220, 220);
  pdf.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 20;

  // Flatten top-level lists into individual <li> nodes so bullets render cleanly
  const blockNodes: Element[] = [];
  for (const child of Array.from(tempDiv.children)) {
    const tag = child.tagName.toLowerCase();
    if (tag === 'ul' || tag === 'ol') {
      blockNodes.push(...Array.from(child.querySelectorAll('li')));
    } else {
      blockNodes.push(child);
    }
  }

  for (let i = 0; i < blockNodes.length; i++) {
    const node = blockNodes[i];
    const text = node.textContent?.trim() || '';
    if (!text) continue;

    const tagName = node.tagName.toLowerCase();

    if (tagName === 'h1' || tagName === 'h2' || tagName === 'h3') {
      if (cursorY > pageHeight - margin - 50) {
        pdf.addPage();
        cursorY = margin + 20;
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(tagName === 'h1' ? 16 : tagName === 'h2' ? 14 : 12);
      pdf.setTextColor(30, 41, 59);
      cursorY += 10;
      const headingLines = pdf.splitTextToSize(text, maxWidth);
      for (const hLine of headingLines) {
        pdf.text(hLine, margin, cursorY);
        cursorY += tagName === 'h1' ? 20 : 16;
      }
    } else if (tagName === 'table') {
      const rows: string[][] = [];
      const trElements = Array.from(node.querySelectorAll('tr'));
      trElements.forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll('td, th')).map((c) => c.textContent?.trim() || '');
        if (cells.length > 0) rows.push(cells);
      });

      if (rows.length > 0) {
        autoTable(pdf, {
          startY: cursorY,
          head: rows.length > 1 ? [rows[0]] : undefined,
          body: rows.length > 1 ? rows.slice(1) : rows,
          margin: { left: margin, right: margin },
          theme: 'striped',
          styles: { fontSize: 9, cellPadding: 5, valign: 'middle' },
          headStyles: { fillColor: [30, 64, 175], textColor: [255, 255, 255], fontStyle: 'bold' }
        });
        cursorY = (pdf as any).lastAutoTable.finalY + 15;
      }
    } else {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.setTextColor(51, 51, 51);

      const isBullet = tagName === 'li';
      const displayText = isBullet ? `•  ${text}` : text;
      const indent = isBullet ? 10 : 0;
      const lines = pdf.splitTextToSize(displayText, maxWidth - indent);

      for (const line of lines) {
        if (cursorY > pageHeight - margin - 20) {
          pdf.addPage();
          cursorY = margin + 20;
        }
        pdf.text(line, margin + indent, cursorY);
        cursorY += 14;
      }
      cursorY += 6;
    }

    const percent = Math.round(45 + ((i + 1) / Math.max(1, blockNodes.length)) * 45);
    onProgress?.(percent, `Rendering document section ${i + 1} of ${blockNodes.length}...`);
  }

  onProgress?.(95, 'Finalizing PDF document...');
  const pdfBlob = pdf.output('blob');
  onProgress?.(100, 'PDF generation complete!');
  return pdfBlob;
}

/**
 * Helpers for Excel (.xlsx / .xls / .csv) to PDF alignment & layout
 */
const NUMERIC_LIKE_REGEX = /^[+-]?([$€£¥₹]\s?)?\d{1,3}(,\d{3})*(\.\d+)?%?$|^[+-]?\d+(\.\d+)?%?$/;

function formatWorksheetCell(cell: XLSX.CellObject | undefined): string {
  if (!cell) return '';
  if (typeof cell.w === 'string' && cell.w.length > 0) {
    return cell.w.trim();
  }
  if (cell.t === 'd' && cell.v instanceof Date && !Number.isNaN(cell.v.getTime())) {
    const y = cell.v.getFullYear();
    const m = String(cell.v.getMonth() + 1).padStart(2, '0');
    const d = String(cell.v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  try {
    const formatted = XLSX.utils.format_cell(cell);
    if (formatted !== undefined && formatted !== null) return String(formatted).trim();
  } catch {}
  return cell.v !== undefined && cell.v !== null ? String(cell.v).trim() : '';
}

function resolveCellHAlign(
  cell: XLSX.CellObject | undefined,
  text: string,
  colSpan: number
): 'left' | 'center' | 'right' {
  // Respect explicit Excel cell alignment if present
  const explicit = (cell as any)?.s?.alignment?.horizontal;
  if (explicit === 'left' || explicit === 'center' || explicit === 'right') {
    return explicit;
  }

  if (colSpan > 1) {
    return 'center';
  }

  if (cell) {
    if (cell.t === 'n') return 'right';
    if (cell.t === 'b' || cell.t === 'd') return 'center';
  }

  if (text && NUMERIC_LIKE_REGEX.test(text)) {
    return 'right';
  }

  return 'left';
}

function isSummaryRow(texts: string[]): boolean {
  return texts.some((t) => /^(grand\s+)?(sub)?total:?$|^summary:?$|^net\s+total:?$/i.test(t.trim()));
}

/**
 * 3. Excel (.xlsx / .xls / .csv) to PDF conversion
 * Preserves merged cells, column widths, Excel number formatting, horizontal/vertical alignment,
 * title banners, totals rows, and clean multi-page headers/footers.
 */
export async function convertExcelToPdf(
  excelFile: File,
  options: { orientation: 'portrait' | 'landscape'; selectedSheet?: string; allSheets?: boolean },
  onProgress?: (percent: number, message: string) => void
): Promise<Blob> {
  onProgress?.(15, 'Reading workbook and sheets...');
  const arrayBuffer = await excelFile.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, {
    type: 'array',
    cellDates: true,
    cellNF: true,
    cellStyles: true
  });

  const sheetNames = workbook.SheetNames;
  if (sheetNames.length === 0) {
    throw new Error('No sheets found in Excel file.');
  }

  const sheetsToProcess = options.allSheets
    ? sheetNames
    : [options.selectedSheet || sheetNames[0]];

  onProgress?.(35, `Formatting ${sheetsToProcess.length} sheet${sheetsToProcess.length > 1 ? 's' : ''} for PDF...`);

  const pdf = new jsPDF({
    orientation: options.orientation,
    unit: 'pt',
    format: 'a4'
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 28;
  const marginTop = 28;
  const marginBottom = 34;
  const usableWidth = pageWidth - marginX * 2;
  let firstSheet = true;

  for (let s = 0; s < sheetsToProcess.length; s++) {
    const sheetName = sheetsToProcess[s];
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    if (!firstSheet) {
      pdf.addPage();
    }
    firstSheet = false;

    // Sheet Title Header (aligned exactly with table marginX)
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.setTextColor(15, 23, 42);
    pdf.text(`Sheet: ${sheetName}`, marginX, marginTop + 10);

    const ref = sheet['!ref'];
    if (!ref) {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(9);
      pdf.setTextColor(100, 116, 139);
      pdf.text('(This worksheet is empty)', marginX, marginTop + 30);
      continue;
    }

    const fullRange = XLSX.utils.decode_range(ref);
    const merges: XLSX.Range[] = Array.isArray(sheet['!merges']) ? sheet['!merges'] : [];

    // Find exact non-empty bounding box so formatted blank trailing rows/cols don't squish alignment
    let minR = fullRange.e.r;
    let maxR = fullRange.s.r;
    let minC = fullRange.e.c;
    let maxC = fullRange.s.c;
    let hasAnyData = false;

    for (let r = fullRange.s.r; r <= fullRange.e.r; r++) {
      for (let c = fullRange.s.c; c <= fullRange.e.c; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        const text = formatWorksheetCell(sheet[addr]);
        if (text !== '') {
          hasAnyData = true;
          if (r < minR) minR = r;
          if (r > maxR) maxR = r;
          if (c < minC) minC = c;
          if (c > maxC) maxC = c;
        }
      }
    }

    if (!hasAnyData) {
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(9);
      pdf.setTextColor(100, 116, 139);
      pdf.text('(This worksheet has no visible data)', marginX, marginTop + 30);
      continue;
    }

    // Expand bounding box to include active merges touching populated cells
    for (const m of merges) {
      const originAddr = XLSX.utils.encode_cell({ r: m.s.r, c: m.s.c });
      if (formatWorksheetCell(sheet[originAddr]) !== '') {
        minR = Math.min(minR, m.s.r);
        maxR = Math.max(maxR, m.e.r);
        minC = Math.min(minC, m.s.c);
        maxC = Math.max(maxC, m.e.c);
      }
    }

    const rowCount = maxR - minR + 1;
    const colCount = maxC - minC + 1;

    // Index merged regions in local coordinates
    const mergeOriginMap = new Map<string, { colSpan: number; rowSpan: number }>();
    const mergeCoveredSet = new Set<string>();

    for (const m of merges) {
      const sr = Math.max(minR, m.s.r) - minR;
      const er = Math.min(maxR, m.e.r) - minR;
      const sc = Math.max(minC, m.s.c) - minC;
      const ec = Math.min(maxC, m.e.c) - minC;
      if (sr > er || sc > ec) continue;

      const colSpan = ec - sc + 1;
      const rowSpan = er - sr + 1;
      if (colSpan === 1 && rowSpan === 1) continue;

      mergeOriginMap.set(`${sr},${sc}`, { colSpan, rowSpan });
      for (let r = sr; r <= er; r++) {
        for (let c = sc; c <= ec; c++) {
          if (r !== sr || c !== sc) {
            mergeCoveredSet.add(`${r},${c}`);
          }
        }
      }
    }

    // Extract cell matrix (values + metadata)
    const rawCells: Array<Array<{ cell?: XLSX.CellObject; text: string }>> = [];
    for (let r = 0; r < rowCount; r++) {
      const rowArr: Array<{ cell?: XLSX.CellObject; text: string }> = [];
      for (let c = 0; c < colCount; c++) {
        const addr = XLSX.utils.encode_cell({ r: minR + r, c: minC + c });
        const cell = sheet[addr] as XLSX.CellObject | undefined;
        rowArr.push({ cell, text: formatWorksheetCell(cell) });
      }
      rawCells.push(rowArr);
    }

    // Detect if Row 0 is a Title Banner (e.g., "Quarterly Performance Report - 2026") above real column headers
    let startTableRow = 0;
    let startY = marginTop + 22;

    if (rowCount >= 3) {
      const row0NonEmpty = rawCells[0].filter((x) => x.text !== '');
      const row1NonEmpty = rawCells[1].filter((x) => x.text !== '');
      const row0Merge = mergeOriginMap.get('0,0');
      const row0HasVerticalMerge = Array.from(
        { length: colCount },
        (_, c) => (mergeOriginMap.get(`0,${c}`)?.rowSpan ?? 1) > 1
      ).some(Boolean);
      const isMergedBanner = Boolean(
        !row0HasVerticalMerge &&
          row0Merge &&
          row0Merge.rowSpan === 1 &&
          row0Merge.colSpan >= Math.max(2, Math.ceil(colCount * 0.6))
      );
      const isSingleCellBanner =
        !row0HasVerticalMerge && row0NonEmpty.length === 1 && row1NonEmpty.length >= 2;

      if (isMergedBanner || isSingleCellBanner) {
        const bannerText = row0NonEmpty[0]?.text || '';
        if (bannerText) {
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(10);
          pdf.setTextColor(71, 85, 105);
          pdf.text(bannerText, marginX, marginTop + 26);
          startY = marginTop + 38;
        }
        startTableRow = 1;
      }
    }

    // Determine header row span (usually 1 row, or multi-row if header has vertical merges)
    let headerRowCount = rowCount - startTableRow >= 2 ? 1 : 0;
    if (headerRowCount === 1) {
      for (let c = 0; c < colCount; c++) {
        const m = mergeOriginMap.get(`${startTableRow},${c}`);
        if (m && m.rowSpan > headerRowCount && startTableRow + m.rowSpan < rowCount) {
          headerRowCount = m.rowSpan;
        }
      }
    }

    // Infer dominant column data alignment so column headers line up vertically with numeric/text data
    const columnAlignments: Array<'left' | 'center' | 'right'> = [];
    for (let c = 0; c < colCount; c++) {
      let rightVotes = 0;
      let centerVotes = 0;
      let leftVotes = 0;
      for (let r = startTableRow + headerRowCount; r < rowCount; r++) {
        if (mergeCoveredSet.has(`${r},${c}`) || mergeOriginMap.has(`${r},${c}`)) continue;
        const { cell, text } = rawCells[r][c];
        if (!text) continue;
        const align = resolveCellHAlign(cell, text, 1);
        if (align === 'right') rightVotes++;
        else if (align === 'center') centerVotes++;
        else leftVotes++;
      }
      if (rightVotes > 0 && rightVotes >= leftVotes && rightVotes >= centerVotes) {
        columnAlignments.push('right');
      } else if (centerVotes > 0 && centerVotes > leftVotes) {
        columnAlignments.push('center');
      } else {
        columnAlignments.push('left');
      }
    }

    // Compute proportional column widths from Excel !cols + measured cell content
    const sheetCols = sheet['!cols'] || [];
    const weights: number[] = [];
    for (let c = 0; c < colCount; c++) {
      let maxChars = 4;
      for (let r = startTableRow; r < rowCount; r++) {
        if (mergeCoveredSet.has(`${r},${c}`)) continue;
        const merge = mergeOriginMap.get(`${r},${c}`);
        const text = rawCells[r][c].text;
        if (!text) continue;
        const longestLine = Math.max(...text.split(/\r?\n/).map((line) => line.length));
        const effectiveLen = merge ? longestLine / merge.colSpan : longestLine;
        if (effectiveLen > maxChars) maxChars = effectiveLen;
      }

      const colMeta = sheetCols[minC + c];
      let excelWch = 0;
      if (colMeta?.wch && colMeta.wch > 0) {
        excelWch = colMeta.wch;
      } else if (colMeta?.wpx && colMeta.wpx > 0) {
        excelWch = colMeta.wpx / 7;
      }

      const blended = excelWch > 0 ? Math.max(maxChars + 2, excelWch) : maxChars + 3;
      weights.push(Math.max(6, Math.min(44, blended)));
    }

    const maxColsSinglePage = options.orientation === 'landscape' ? 14 : 9;
    const useHorizontalBreak = colCount > maxColsSinglePage;

    const avgColWidth = usableWidth / colCount;
    const fontSize = useHorizontalBreak
      ? 7.5
      : avgColWidth >= 85
      ? 9
      : avgColWidth >= 60
      ? 8
      : avgColWidth >= 42
      ? 7
      : 6.2;
    const cellPadding = useHorizontalBreak
      ? 3.5
      : avgColWidth >= 85
      ? 5
      : avgColWidth >= 60
      ? 4
      : 3;

    const columnStyles: Record<number, Partial<Styles>> = {};
    if (!useHorizontalBreak) {
      const totalWeight = weights.reduce((acc, w) => acc + w, 0) || colCount;
      const minColWidth = Math.min(34, usableWidth / colCount);
      const rawWidths = weights.map((w) => Math.max(minColWidth, (w / totalWeight) * usableWidth));
      const sumRaw = rawWidths.reduce((acc, w) => acc + w, 0);
      const scale = usableWidth / sumRaw;

      for (let c = 0; c < colCount; c++) {
        columnStyles[c] = {
          cellWidth: Number((rawWidths[c] * scale).toFixed(2)),
          halign: columnAlignments[c]
        };
      }
    } else {
      for (let c = 0; c < colCount; c++) {
        columnStyles[c] = {
          cellWidth: Math.max(48, Math.min(130, weights[c] * 5.2)),
          halign: columnAlignments[c]
        };
      }
    }

    // Build structured autoTable head and body arrays with proper colSpan/rowSpan & alignment
    const buildAutoTableRow = (r: number, isHeader: boolean): CellInput[] => {
      const rowTexts = rawCells[r].map((x) => x.text);
      const summary = !isHeader && isSummaryRow(rowTexts);
      const rowCells: CellInput[] = [];

      for (let c = 0; c < colCount; c++) {
        const key = `${r},${c}`;
        if (mergeCoveredSet.has(key)) continue;

        const merge = mergeOriginMap.get(key);
        const { cell, text } = rawCells[r][c];
        const colSpan = merge?.colSpan ?? 1;
        const rowSpan = merge?.rowSpan ?? 1;

        const explicitAlign = (cell as any)?.s?.alignment?.horizontal;
        const halign: 'left' | 'center' | 'right' =
          explicitAlign === 'left' || explicitAlign === 'center' || explicitAlign === 'right'
            ? explicitAlign
            : isHeader
            ? colSpan > 1
              ? 'center'
              : columnAlignments[c]
            : resolveCellHAlign(cell, text, colSpan);

        const cellStyles: Partial<Styles> = {
          halign,
          valign: 'middle'
        };

        if (summary) {
          cellStyles.fontStyle = 'bold';
          cellStyles.fillColor = [238, 242, 255];
          cellStyles.textColor = [15, 23, 42];
        } else if (!isHeader && colSpan > 1) {
          cellStyles.fontStyle = 'bold';
          cellStyles.fillColor = [241, 245, 249];
        }

        const cellDef: Record<string, any> = {
          content: text,
          styles: cellStyles
        };
        if (colSpan > 1) cellDef.colSpan = colSpan;
        if (rowSpan > 1) cellDef.rowSpan = rowSpan;

        rowCells.push(cellDef as CellInput);
      }

      return rowCells;
    };

    const headRows: CellInput[][] = [];
    for (let r = startTableRow; r < startTableRow + headerRowCount; r++) {
      headRows.push(buildAutoTableRow(r, true));
    }

    const bodyRows: CellInput[][] = [];
    for (let r = startTableRow + headerRowCount; r < rowCount; r++) {
      bodyRows.push(buildAutoTableRow(r, false));
    }

    autoTable(pdf, {
      startY,
      head: headRows.length > 0 ? headRows : undefined,
      body: bodyRows,
      margin: { left: marginX, right: marginX, top: marginTop, bottom: marginBottom },
      tableWidth: useHorizontalBreak ? 'wrap' : usableWidth,
      horizontalPageBreak: useHorizontalBreak,
      horizontalPageBreakRepeat: useHorizontalBreak ? 0 : undefined,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize,
        cellPadding,
        overflow: 'linebreak',
        valign: 'middle',
        lineColor: [203, 213, 225],
        lineWidth: 0.5,
        textColor: [30, 41, 59]
      },
      headStyles: {
        fillColor: [30, 64, 175],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        valign: 'middle'
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles
    });

    const percent = Math.round(35 + ((s + 1) / sheetsToProcess.length) * 55);
    onProgress?.(percent, `Generated PDF table for ${sheetName}...`);
  }

  // Add aligned footer with page numbers across all generated pages
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(148, 163, 184);
    pdf.text(excelFile.name, marginX, pageHeight - 14);
    pdf.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 14, { align: 'right' });
  }

  onProgress?.(95, 'Building final PDF output...');
  const pdfBlob = pdf.output('blob');
  onProgress?.(100, 'Excel to PDF conversion complete!');
  return pdfBlob;
}

/**
 * 4. JPG/PNG/WebP to PDF conversion (Batch support with reordering)
 */
export async function convertImagesToPdf(
  images: Array<{ file: File; orientation?: 'portrait' | 'landscape' | 'auto' }>,
  options: { pageSize: 'a4' | 'letter' | 'fit'; margin: number },
  onProgress?: (percent: number, message: string) => void
): Promise<Blob> {
  if (images.length === 0) {
    throw new Error('Please select at least one image to convert.');
  }

  let pdf: jsPDF | null = null;

  for (let i = 0; i < images.length; i++) {
    const item = images[i];
    onProgress?.(
      Math.round(((i + 1) / images.length) * 80),
      `Processing image ${i + 1} of ${images.length} (${item.file.name})...`
    );

    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error(`Failed to read image ${item.file.name}`));
      reader.readAsDataURL(item.file);
    });

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Failed to decode image ${item.file.name}`));
      el.src = rawDataUrl;
    });

    const imgWidth = img.naturalWidth || img.width;
    const imgHeight = img.naturalHeight || img.height;

    // Normalize WebP or any non-JPEG/PNG image via canvas so jsPDF always embeds cleanly
    let embedDataUrl = rawDataUrl;
    let imgFormat: 'PNG' | 'JPEG' = 'JPEG';
    const lowerType = (item.file.type || '').toLowerCase();
    const lowerName = item.file.name.toLowerCase();

    if (lowerType.includes('png') || lowerName.endsWith('.png')) {
      imgFormat = 'PNG';
    } else if (lowerType.includes('jpeg') || lowerType.includes('jpg') || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
      imgFormat = 'JPEG';
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = imgWidth;
      canvas.height = imgHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      embedDataUrl = canvas.toDataURL('image/png');
      imgFormat = 'PNG';
    }

    const isLandscape = imgWidth > imgHeight;

    if (i === 0) {
      if (options.pageSize === 'fit') {
        pdf = new jsPDF({
          orientation: isLandscape ? 'landscape' : 'portrait',
          unit: 'pt',
          format: [imgWidth, imgHeight]
        });
      } else {
        pdf = new jsPDF({
          orientation: isLandscape ? 'landscape' : 'portrait',
          unit: 'pt',
          format: options.pageSize
        });
      }
    } else {
      if (options.pageSize === 'fit') {
        pdf!.addPage([imgWidth, imgHeight], isLandscape ? 'landscape' : 'portrait');
      } else {
        pdf!.addPage(options.pageSize, isLandscape ? 'landscape' : 'portrait');
      }
    }

    const pageWidth = pdf!.internal.pageSize.getWidth();
    const pageHeight = pdf!.internal.pageSize.getHeight();
    const margin = options.pageSize === 'fit' ? 0 : options.margin;

    const availableWidth = pageWidth - margin * 2;
    const availableHeight = pageHeight - margin * 2;

    const widthRatio = availableWidth / imgWidth;
    const heightRatio = availableHeight / imgHeight;
    const bestRatio = Math.min(widthRatio, heightRatio);

    const renderWidth = imgWidth * bestRatio;
    const renderHeight = imgHeight * bestRatio;
    const posX = margin + (availableWidth - renderWidth) / 2;
    const posY = margin + (availableHeight - renderHeight) / 2;

    pdf!.addImage(embedDataUrl, imgFormat, posX, posY, renderWidth, renderHeight, undefined, 'FAST');
  }

  onProgress?.(95, 'Assembling multi-page PDF document...');
  const pdfBlob = pdf!.output('blob');
  onProgress?.(100, 'Images successfully converted to PDF!');
  return pdfBlob;
}
