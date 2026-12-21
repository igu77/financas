import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { MonthSummary } from '../types/finance';
import { formatBRL, formatDateBR, formatMonthFull } from './format';
import type { WrappedYearData } from './engine';
import {
  isNativePlatform,
  saveNativeFile,
  type NativeSaveFileResult,
} from '../native/widgetBridge';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function extractBase64FromDataUri(dataUri: string): string {
  const commaIdx = dataUri.indexOf(',');
  return commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
}

export async function exportMonthsToCSV(
  summaries: MonthSummary[],
  filename = 'horizonte-saldos.csv'
): Promise<NativeSaveFileResult> {
  const header = [
    'Mês',
    'Data',
    'Entradas (R$)',
    'Saídas (R$)',
    'Diários Considerado (R$)',
    'Economias (R$)',
    'Cartão (R$)',
    'Saldo Projetado (R$)',
  ];
  const rows: string[][] = [header];

  for (const m of summaries) {
    const label = formatMonthFull(m.year, m.month);
    for (const d of m.days) {
      rows.push([
        label,
        formatDateBR(d.date),
        d.entradas.toFixed(2).replace('.', ','),
        d.saidas.toFixed(2).replace('.', ','),
        d.diariosConsiderado.toFixed(2).replace('.', ','),
        d.economias.toFixed(2).replace('.', ','),
        d.cartao.toFixed(2).replace('.', ','),
        d.runningBalance.toFixed(2).replace('.', ','),
      ]);
    }
  }

  const csvContent =
    '\uFEFF' + rows.map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(';')).join('\n');

  if (isNativePlatform()) {
    return saveNativeFile({
      fileName: filename,
      mimeType: 'text/csv',
      contentText: csvContent,
    });
  }

  triggerDownload(new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }), filename);
  return { saved: true, cancelled: false, fileName: filename };
}

export async function exportMonthsToXLSX(
  summaries: MonthSummary[],
  filename = 'horizonte-saldos.xlsx'
): Promise<NativeSaveFileResult> {
  const wb = XLSX.utils.book_new();

  // Consolidated summary sheet
  const summaryRows = summaries.map((m) => ({
    Mês: formatMonthFull(m.year, m.month),
    Entradas: m.totals.entradas,
    Saídas: m.totals.saidas,
    Diários: m.totals.diariosConsiderado,
    Economias: m.totals.economias,
    Cartão: m.totals.cartao,
    Performance: m.calculations.performance,
    'Custo de Vida': m.calculations.custoDeVida,
    'Saldo Final': m.closingBalance,
  }));
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumo Mensal');

  // Detailed daily sheet
  const dailyRows = summaries.flatMap((m) =>
    m.days.map((d) => ({
      Data: formatDateBR(d.date),
      Entradas: d.entradas,
      Saídas: d.saidas,
      'Diário Realizado': d.diariosRealizado,
      'Diário Considerado': d.diariosConsiderado,
      Economias: d.economias,
      Cartão: d.cartao,
      'Saldo Projetado': d.runningBalance,
    }))
  );
  const wsDaily = XLSX.utils.json_to_sheet(dailyRows);
  XLSX.utils.book_append_sheet(wb, wsDaily, 'Projeção Diária');

  if (isNativePlatform()) {
    const contentBase64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }) as string;
    return saveNativeFile({
      fileName: filename,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      contentBase64,
    });
  }

  XLSX.writeFile(wb, filename);
  return { saved: true, cancelled: false, fileName: filename };
}

export async function exportMonthsToPDF(
  summaries: MonthSummary[],
  filename = 'horizonte-saldos.pdf'
): Promise<NativeSaveFileResult> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(30, 32, 34);
  doc.text('Horizonte de Saldos — Relatório Financeiro', 14, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(104, 109, 118);
  const periodLabel =
    summaries.length === 1
      ? formatMonthFull(summaries[0].year, summaries[0].month)
      : `${formatMonthFull(summaries[0].year, summaries[0].month)} até ${formatMonthFull(
          summaries[summaries.length - 1].year,
          summaries[summaries.length - 1].month
        )}`;
  doc.text(`Período: ${periodLabel} · Valores em BRL (R$)`, 14, 24);

  autoTable(doc, {
    startY: 30,
    head: [['Mês', 'Entradas', 'Saídas', 'Diários', 'Economias', 'Cartão', 'Performance', 'Saldo Final']],
    body: summaries.map((m) => [
      formatMonthFull(m.year, m.month),
      formatBRL(m.totals.entradas),
      formatBRL(m.totals.saidas),
      formatBRL(m.totals.diariosConsiderado),
      formatBRL(m.totals.economias),
      formatBRL(m.totals.cartao),
      formatBRL(m.calculations.performance),
      formatBRL(m.closingBalance),
    ]),
    styles: { fontSize: 7.5, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 32, 34], textColor: 255 },
  });

  if (summaries.length === 1) {
    const m = summaries[0];
    const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 55;
    autoTable(doc, {
      startY: lastY + 8,
      head: [['Dia', 'Entradas', 'Saídas', 'Diários', 'Economias', 'Cartão', 'Saldo']],
      body: m.days.map((d) => [
        formatDateBR(d.date),
        d.entradas > 0 ? formatBRL(d.entradas) : '—',
        d.saidas > 0 ? formatBRL(d.saidas) : '—',
        d.diariosConsiderado > 0 ? formatBRL(d.diariosConsiderado) : '—',
        d.economias > 0 ? formatBRL(d.economias) : '—',
        d.cartao > 0 ? formatBRL(d.cartao) : '—',
        formatBRL(d.runningBalance),
      ]),
      styles: { fontSize: 7, cellPadding: 1.8 },
      headStyles: { fillColor: [255, 107, 53], textColor: 255 },
    });
  }

  if (isNativePlatform()) {
    const dataUri = doc.output('datauristring');
    return saveNativeFile({
      fileName: filename,
      mimeType: 'application/pdf',
      contentBase64: extractBase64FromDataUri(dataUri),
    });
  }

  doc.save(filename);
  return { saved: true, cancelled: false, fileName: filename };
}

/** Generate a shareable PNG image of annual Retrospectiva via HTML Canvas */
export async function downloadWrappedCardPNG(
  data: WrappedYearData,
  privacy: boolean
): Promise<NativeSaveFileResult> {
  const year = data.year;
  const shortYear = String(year).slice(2);
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { saved: false, cancelled: false };

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#1E2022');
  grad.addColorStop(1, '#2D1D17');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle accent bar
  ctx.fillStyle = '#FF6B35';
  ctx.fillRect(80, 96, 120, 12);

  // Brand title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Horizonte de Saldos', 80, 175);

  ctx.fillStyle = '#FF9F7A';
  ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Retrospectiva ${year}`, 80, 222);

  // Main highlight card
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.roundRect(80, 280, 920, 230, 28);
  ctx.fill();

  ctx.fillStyle = '#C7CCD6';
  ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Taxa de economia no ano', 130, 355);

  ctx.fillStyle = '#8FF7BD';
  ctx.font = '800 84px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${data.savingsRate.toFixed(1).replace('.', ',')}%`, 130, 455);

  // Grid metrics
  const metrics = [
    {
      label: 'Melhor mês',
      value: `${data.bestMonth.label}/${shortYear}`,
      sub: privacy ? 'Performance positiva' : formatBRL(data.bestMonth.performance),
    },
    {
      label: 'Meses no verde',
      value: `${data.greenMonthsCount} de 12`,
      sub: 'Semáforo confortável',
    },
    {
      label: 'Total economizado',
      value: privacy ? 'Meta em evolução' : formatBRL(data.totalEconomizado),
      sub: 'Guardado para metas',
    },
    {
      label: 'Diário médio anual',
      value: privacy ? 'Controlado' : `${formatBRL(data.annualDiarioMedio)}/dia`,
      sub: 'Média nos 365 dias',
    },
  ];

  metrics.forEach((m, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 80 + col * 475;
    const y = 550 + row * 215;

    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(x, y, 445, 185, 24);
    ctx.fill();

    ctx.fillStyle = '#A1A7B3';
    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(m.label, x + 36, y + 58);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 42px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(m.value, x + 36, y + 116);

    ctx.fillStyle = '#FF9F7A';
    ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(m.sub, x + 36, y + 154);
  });

  // Top Tags
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Principais tags de ${year}`, 80, 1040);

  data.topTags.slice(0, 4).forEach((t, idx) => {
    const y = 1105 + idx * 52;
    ctx.fillStyle = '#E5E7EB';
    ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${t.emoji} ${t.name}`, 80, y);

    ctx.fillStyle = '#8FF7BD';
    ctx.textAlign = 'right';
    ctx.fillText(
      privacy ? `${t.share.toFixed(1).replace('.', ',')}%` : `${formatBRL(t.total)} (${t.share.toFixed(1).replace('.', ',')}%)`,
      1000,
      y
    );
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = '#6F7682';
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Gerado no app Horizonte de Saldos', 80, 1300);

  const fileName = `retrospectiva-${year}-horizonte.png`;
  if (isNativePlatform()) {
    const dataUrl = canvas.toDataURL('image/png');
    return saveNativeFile({
      fileName,
      mimeType: 'image/png',
      contentBase64: extractBase64FromDataUri(dataUrl),
    });
  }

  return new Promise<NativeSaveFileResult>((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) {
        triggerDownload(blob, fileName);
        resolve({ saved: true, cancelled: false, fileName });
      } else {
        resolve({ saved: false, cancelled: false });
      }
    }, 'image/png');
  });
}
