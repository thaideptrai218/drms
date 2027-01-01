import type { ImportItem, ImportKind } from '@drms/shared';
import { Icon } from '@/components/ui/icon';
import { groupItems, type ImportGroup } from '@/lib/import-groups';

/** Enough to check a few; a list of thousands would freeze a phone. */
const MAX_LINES = 200;

function Folds({ groups, icon }: { groups: ImportGroup[]; icon: 'ok' | 'warn' | 'file' }) {
  return (
    <div className="set">
      {groups.map(({ id, title, hint, items }) => (
        <details key={id} className={icon === 'ok' ? 'fold ok' : 'fold'}>
          <summary>
            <Icon name={icon} />
            <span className="g">
              <h3>{title}</h3>
              {hint && <span className="s mut ln">{hint}</span>}
            </span>
            <Icon name="next" />
          </summary>
          <ul>
            {items.slice(0, MAX_LINES).map((item) => (
              <li key={`${item.row} ${item.code}`}>
                <b style={{ fontWeight: 600 }}>{[item.code, item.name].filter(Boolean).join(', ') || `Dòng ${item.row}`}</b>
                <span className="s mut ln">
                  Dòng {item.row}. {item.detail}
                </span>
              </li>
            ))}
            {items.length > MAX_LINES && <li className="s mut">Và {items.length - MAX_LINES} dòng nữa.</li>}
          </ul>
        </details>
      ))}
    </div>
  );
}

/** What a file does or did, grouped; each group opens to show its lines. */
export function ImportItems({ items, kind }: { items: ImportItem[]; kind: ImportKind }) {
  const { good, check, skipped } = groupItems(items, kind);
  return (
    <>
      {good.length > 0 && <Folds groups={good} icon="ok" />}
      {check.length > 0 && (
        <section style={{ display: 'grid', gap: 10 }}>
          <h2>Cần xem</h2>
          <Folds groups={check} icon="warn" />
        </section>
      )}
      {skipped.length > 0 && (
        <section style={{ display: 'grid', gap: 10 }}>
          <h2>Bỏ qua</h2>
          <Folds groups={skipped} icon="file" />
        </section>
      )}
    </>
  );
}
