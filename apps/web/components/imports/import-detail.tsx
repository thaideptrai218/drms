'use client';

import { type ImportKind, importPreviewSchema, importSummarySchema, undoResultSchema } from '@drms/shared';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { LoadState } from '@/components/ui/load-state';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiCall, errorMessage } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import { ImportItems } from './import-items';
import { importedAt } from './import-screen';

const summariesSchema = importSummarySchema.array();

/** One earlier import: what it did, and a way to take it back. */
export function ImportDetail({ kind }: { kind: ImportKind }) {
  const { id } = useParams<{ id: string }>();
  const back = kind === 'customers' ? '/khach/nhap' : '/hoa-don/nhap';
  const thing = kind === 'customers' ? 'khách' : 'hóa đơn';
  const summaries = useResource(`/imports?kind=${kind}`, summariesSchema);
  const lines = useResource(`/imports/${id}/items`, importPreviewSchema);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [result, setResult] = useState<{ removed: number; kept: number }>();

  if (!lines.data) return <LoadState title="Lần nhập" back={back} error={lines.error} retry={lines.retry} />;
  const summary = summaries.data?.find((candidate) => candidate.id === id);

  async function undo() {
    setBusy(true);
    setProblem('');
    try {
      setResult(await apiCall(`/imports/${id}/undo`, undoResultSchema, { method: 'POST' }));
      summaries.refresh();
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ScreenHeader title={summary?.fileName ?? 'Lần nhập'} subtitle={summary && importedAt(summary)} back={back} />
      <div className="scroll pad">
        <div className="stack">
          {result && (
            <div role="status">
              <Notice icon="ok">
                Đã xóa {result.removed} {thing}.{result.kept > 0 && ` Giữ lại ${result.kept} vì đã dùng hoặc đã sửa.`}
              </Notice>
            </div>
          )}
          {!result && summary?.undone && <Notice icon="warn">Lần nhập này đã hoàn tác.</Notice>}
          <ImportItems items={lines.data.items} kind={kind} />
        </div>
      </div>
      {summary && !summary.undone && !result && (
        <div className="dock">
          {problem && (
            <div role="alert">
              <Notice icon="warn">{problem}</Notice>
            </div>
          )}
          {asking ? (
            <>
              <p>
                Xóa các {thing} do lần này tạo ra, nếu chưa ai dùng hay sửa. Phần cập nhật và hủy trên {thing} cũ thì giữ nguyên.
              </p>
              <div className="pair">
                <Button variant="outline" onClick={() => setAsking(false)} disabled={busy}>
                  Thôi
                </Button>
                <Button onClick={undo} disabled={busy}>
                  {busy ? 'Đang xóa' : 'Hoàn tác'}
                </Button>
              </div>
            </>
          ) : (
            <Button variant="outline" onClick={() => setAsking(true)}>
              Hoàn tác lần nhập này
            </Button>
          )}
        </div>
      )}
    </>
  );
}
