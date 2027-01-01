'use client';

import {
  customerListSchema,
  formatDate,
  type ImportItem,
  type ImportKind,
  importPreviewSchema,
  type ImportSummary,
  importSummarySchema,
  readCustomerTable,
  readInvoiceTable,
  SheetError,
  uniqueInvoiceRows,
  vietnamDate,
} from '@drms/shared';
import Link from 'next/link';
import { type ChangeEvent, useState } from 'react';
import { OpenLinks } from '@/components/customers/open-links';
import { Button, ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiCall, apiGet, errorMessage } from '@/lib/api-client';
import { readExcel } from '@/lib/excel-reader';
import { countChanges } from '@/lib/import-groups';
import { useResource } from '@/lib/use-resource';
import { ImportItems } from './import-items';

const summariesSchema = importSummarySchema.array();

const KIND = {
  customers: {
    title: 'Nhập khách',
    thing: 'khách',
    list: '/khach',
    listLabel: 'Xem sổ khách',
    howTo: 'Trong KiotViet: mở Khách hàng, chọn Xuất file. Dùng thẳng file đó, không cần sửa cột.',
  },
  invoices: {
    title: 'Nhập hóa đơn',
    thing: 'hóa đơn',
    list: '/hoa-don',
    listLabel: 'Xem hóa đơn',
    howTo: 'Trong KiotViet: mở Hóa đơn, chọn Xuất file, rồi File chi tiết. Dùng thẳng file đó, không cần sửa cột.',
  },
};

interface Chosen {
  fileName: string;
  rows: unknown[];
  /** Lines in the file; an invoice has one per product. */
  lines: number;
  items: ImportItem[];
}

async function readFile(file: File, kind: ImportKind): Promise<Omit<Chosen, 'items'>> {
  if (kind === 'customers') {
    const rows = await readExcel(file, readCustomerTable);
    return { fileName: file.name, rows, lines: rows.length };
  }
  const lines = await readExcel(file, readInvoiceTable);
  return { fileName: file.name, rows: uniqueInvoiceRows(lines), lines: lines.length };
}

/** Choose a file, see what it would do, answer its questions, then import. */
export function ImportScreen({ kind }: { kind: ImportKind }) {
  const { title, thing, list, listLabel, howTo } = KIND[kind];
  const [chosen, setChosen] = useState<Chosen>();
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<{ summary: ImportSummary; waitingLinks: number }>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function attempt(work: () => Promise<void>) {
    setBusy(true);
    setProblem('');
    try {
      await work();
    } catch (error) {
      setProblem(error instanceof SheetError ? error.message : errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    void attempt(async () => {
      const read = await readFile(file, kind);
      const { items } = await apiCall(`/imports/${kind}/preview`, importPreviewSchema, { method: 'POST', body: { rows: read.rows } });
      setAnswers({});
      setChosen({ ...read, items });
    }).finally(() => {
      input.value = '';
    });
  }

  const save = ({ fileName, rows }: Chosen) =>
    attempt(async () => {
      const summary = await apiCall(`/imports/${kind}`, importSummarySchema, { method: 'POST', body: { fileName, rows, answers } });
      // The import is safe by now; not knowing the number of links only hides the progress bar.
      const waitingLinks =
        kind === 'customers' ? await apiGet('/customers?search=', customerListSchema).then((page) => page.waitingLinks, () => 0) : 0;
      setDone({ summary, waitingLinks });
    });

  const failure = problem && (
    <div role="alert">
      <Notice icon="warn">{problem}</Notice>
    </div>
  );
  const picker = (label: string, className: string) => (
    <label className={`${className} picker`}>
      <input className="hide" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} onChange={choose} />
      <Icon name="file" />
      {label}
    </label>
  );

  if (done) {
    const { summary, waitingLinks } = done;
    return (
      <>
        <ScreenHeader title={title} subtitle={summary.fileName} back={list} />
        <div className="scroll pad">
          <div className="stack">
            <div role="status">
              <Notice icon="ok">Đã nhập xong. {summaryText(summary)}.</Notice>
            </div>
            {waitingLinks > 0 && <OpenLinks waiting={waitingLinks} />}
            <Link className="lk" href={`${list}/nhap/${summary.id}`}>
              Xem chi tiết hoặc hoàn tác
            </Link>
            {kind === 'invoices' && (
              <Link className="lk" href="/khach/nhap">
                <Icon name="shop" />
                Nhập file khách để lấy tọa độ
              </Link>
            )}
          </div>
        </div>
        <div className="dock">
          <ButtonLink href={list}>{listLabel}</ButtonLink>
        </div>
      </>
    );
  }

  if (!chosen) {
    return (
      <>
        <ScreenHeader title={title} back={list} />
        <div className="scroll pad">
          <div className="stack">
            <p>{howTo}</p>
            {failure}
            <RecentImports kind={kind} />
          </div>
        </div>
        <div className="dock">{picker(busy ? 'Đang đọc file' : 'Chọn file Excel', 'b go')}</div>
      </>
    );
  }

  const { items, lines, fileName } = chosen;
  const questions = items.filter((item) => item.question);
  const open = questions.filter((item) => answers[item.code] === undefined).length;
  // Keeping the old customer, or the invoice in its trip, changes nothing.
  const changes = countChanges(items.filter((item) => !(item.outcome !== 'new' && answers[item.code] === false)));
  return (
    <>
      <ScreenHeader title={title} subtitle={kind === 'customers' ? `${fileName}, ${lines} dòng` : fileName} back={list} />
      <div className="scroll pad">
        <div className="stack">
          {kind === 'invoices' && (
            <p>
              <b>{lines} dòng hàng</b> gộp thành <b>{items.length} hóa đơn</b>
            </p>
          )}
          {questions.length > 0 && (
            <section style={{ display: 'grid', gap: 14 }}>
              <h2>Cần trả lời</h2>
              {questions.map(({ code, question }) => (
                <fieldset key={code} className="tip" style={{ display: 'grid', gap: 10 }}>
                  <legend className="hide">{code}</legend>
                  <span>{question!.text}</span>
                  <span className="pair">
                    {[true, false].map((answer) => (
                      <button
                        key={String(answer)}
                        type="button"
                        className="chip"
                        aria-pressed={answers[code] === answer}
                        onClick={() => setAnswers((current) => ({ ...current, [code]: answer }))}
                      >
                        {answer ? question!.yes : question!.no}
                      </button>
                    ))}
                  </span>
                </fieldset>
              ))}
            </section>
          )}
          <ImportItems items={items} kind={kind} />
          {picker(busy ? 'Chờ một chút' : 'Chọn file khác', 'lk')}
        </div>
      </div>
      <div className="dock">
        {failure}
        <Button onClick={() => save(chosen)} disabled={busy || open > 0 || changes === 0}>
          {busy ? 'Đang xử lý' : open ? `Còn ${open} câu chưa trả lời` : changes ? `Nhập ${changes} ${thing}` : 'Không có gì mới để nhập'}
        </Button>
      </div>
    </>
  );
}

function summaryText({ kind, counts, newCustomers }: ImportSummary) {
  const thing = KIND[kind].thing;
  const parts = [
    counts.new && `${counts.new} ${thing} mới`,
    counts.updated && `${counts.updated} cập nhật`,
    counts.cancelled && `${counts.cancelled} hủy`,
    kind === 'invoices' && newCustomers > 0 && `${newCustomers} khách mới`,
    counts.rejected && `${counts.rejected} dòng không nhập được`,
  ].filter(Boolean);
  return parts.join(', ') || 'Không có gì mới';
}

const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
export const importedAt = ({ at, by }: ImportSummary) => {
  const time = new Date(at);
  return `${clock.format(time)} ngày ${formatDate(vietnamDate(time), vietnamDate(new Date()))}, ${by}`;
};

function RecentImports({ kind }: { kind: ImportKind }) {
  const { data } = useResource(`/imports?kind=${kind}`, summariesSchema);
  if (!data?.length) return null;
  return (
    <section style={{ display: 'grid', gap: 10 }}>
      <h2>Đã nhập gần đây</h2>
      <div className="set">
        {data.map((summary) => (
          <Link key={summary.id} href={`${KIND[kind].list}/nhap/${summary.id}`}>
            <span className="g">
              <h3>{summaryText(summary)}</h3>
              <span className="s mut ln">{importedAt(summary)}</span>
              {summary.undone && <span className="s w ln">Đã hoàn tác</span>}
            </span>
            <Icon name="next" />
          </Link>
        ))}
      </div>
    </section>
  );
}
