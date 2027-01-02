'use client';

import Link from 'next/link';
import type { z } from 'zod';
import { Button, ButtonLink } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useSession } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

interface RecordListProps<Item> {
  title: string;
  /** Screen address; `/moi` creates and `/<id>` edits. */
  path: string;
  api: string;
  schema: z.ZodType<Item[]>;
  /** Left out where records come by themselves. */
  addLabel?: string;
  empty: string;
  row: (item: Item) => { title: string; detail?: string; warning?: string };
}

/** A settings list. Admins can add; everyone else who may open it only reads. */
export function RecordList<Item extends { id: string; active: boolean }>(props: RecordListProps<Item>) {
  const { title, path, api, schema, addLabel, empty, row } = props;
  const { me } = useSession();
  const { data, error, retry } = useResource(api, schema);
  const canEdit = me.role === 'admin';
  return (
    <>
      <ScreenHeader title={title} back="/cai-dat" />
      <div className="scroll pad" style={{ paddingBottom: 24 }} aria-busy={!data && !error}>
        {error && <Notice icon="warn">{error}</Notice>}
        {data?.length === 0 && <p className="mut">{canEdit ? empty : 'Chưa có gì ở đây. Quản trị sẽ thêm.'}</p>}
        {data && data.length > 0 && (
          <div className="set">
            {data.map((item) => {
              const { title: name, detail, warning } = row(item);
              return (
                <Link key={item.id} href={`${path}/${item.id}`}>
                  <span className="g">
                    <h3 className={item.active ? '' : 'mut'}>{name}</h3>
                    {detail && <span className="s mut" style={{ display: 'block' }}>{detail}</span>}
                    {warning && (
                      <span className="s" style={{ display: 'block', color: 'var(--warn-i)', fontWeight: 600 }}>{warning}</span>
                    )}
                  </span>
                  <Icon name="next" />
                </Link>
              );
            })}
          </div>
        )}
      </div>
      {error ? (
        <div className="dock">
          <Button onClick={retry}>Thử lại</Button>
        </div>
      ) : (
        canEdit && addLabel && (
          <div className="dock">
            <ButtonLink href={`${path}/moi`}>
              <Icon name="plus" />
              {addLabel}
            </ButtonLink>
          </div>
        )
      )}
    </>
  );
}
