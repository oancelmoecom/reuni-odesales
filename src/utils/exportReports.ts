import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { FinancialMovement, Meeting } from '../types/sales';
import { formatBRL, formatDateBR } from './formatters';

const STATUS_LABELS: Record<Meeting['status'], string> = {
  agendada: 'Agendada',
  confirmada: 'Confirmada',
  realizada: 'Realizada',
  cancelada: 'Cancelada',
  nao_compareceu: 'Não compareceu',
};

const OUTCOME_LABELS: Record<Meeting['saleOutcome'], string> = {
  pendente: 'Pendente',
  realizada_previsto: 'Vendida (Previsto)',
  realizada_diferente: 'Vendida (Valor Ajustado)',
  nao_realizada: 'Venda Não Aprovada',
};

export function exportMeetingsExcel(
  meetings: Meeting[],
  movements: FinancialMovement[],
  filename = 'reuniao-de-sales-relatorio.xlsx'
): void {
  const meetingsRows = meetings.map((m) => ({
    Cliente: m.clientName,
    'Telefone / WhatsApp': m.clientPhone || '—',
    Data: formatDateBR(m.date),
    Horário: m.startTime,
    'Produto / Serviço': m.productOrService || '—',
    'Valor Previsto (R$)': m.predictedValue,
    'Valor Vendido (R$)': m.realizedValue !== null ? m.realizedValue : 0,
    'Status Reunião': STATUS_LABELS[m.status],
    'Resultado Venda': OUTCOME_LABELS[m.saleOutcome],
    'Observação / Motivo': m.lossReason || '',
  }));

  const wb = XLSX.utils.book_new();
  const wsMeetings = XLSX.utils.json_to_sheet(
    meetingsRows.length > 0
      ? meetingsRows
      : [{ Mensagem: 'Nenhuma reunião registrada no filtro atual.' }]
  );

  XLSX.utils.book_append_sheet(wb, wsMeetings, 'Reuniões e Vendas');
  if (movements.length > 0) {
    const movRows = movements.map((mov) => ({
      Data: formatDateBR(mov.date),
      Descrição: mov.description,
      Categoria: mov.category,
      'Valor (R$)': mov.amount,
    }));
    const wsMov = XLSX.utils.json_to_sheet(movRows);
    XLSX.utils.book_append_sheet(wb, wsMov, 'Vendas Vinculadas');
  }
  XLSX.writeFile(wb, filename);
}

export function exportMeetingsPDF(
  meetings: Meeting[],
  summary: {
    totalPredicted: number;
    totalRealized: number;
    avgTicket: number;
    closedCount: number;
    periodLabel: string;
  },
  filename = 'reuniao-de-sales-relatorio.pdf'
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  doc.setFillColor(6, 6, 9);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 72, 'F');

  doc.setTextColor(245, 196, 81);
  doc.setFontSize(18);
  doc.text('Reunião de Sales', 36, 32);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text(`Relatório de Reuniões e Faturamento · ${summary.periodLabel}`, 36, 52);

  doc.setTextColor(30, 30, 35);
  doc.setFontSize(10);
  doc.text(
    `Faturamento Líquido: ${formatBRL(summary.totalRealized)}   |   Previsto a Receber: ${formatBRL(summary.totalPredicted)}   |   Vendas Realizadas: ${summary.closedCount}   |   Ticket Médio: ${formatBRL(summary.avgTicket)}`,
    36,
    96
  );

  autoTable(doc, {
    startY: 112,
    head: [
      [
        'Cliente',
        'Data',
        'Horário',
        'Produto / Serviço',
        'Previsto',
        'Vendido',
        'Status',
      ],
    ],
    body:
      meetings.length > 0
        ? meetings.map((m) => [
            m.clientName,
            formatDateBR(m.date),
            m.startTime,
            m.productOrService || '—',
            formatBRL(m.predictedValue),
            m.realizedValue !== null ? formatBRL(m.realizedValue) : '—',
            `${STATUS_LABELS[m.status]} · ${OUTCOME_LABELS[m.saleOutcome]}`,
          ])
        : [['Nenhum registro encontrado para os filtros selecionados.', '', '', '', '', '', '']],
    headStyles: {
      fillColor: [17, 19, 28],
      textColor: [245, 196, 81],
      fontStyle: 'bold',
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
    },
    alternateRowStyles: {
      fillColor: [246, 246, 248],
    },
  });

  doc.save(filename);
}
