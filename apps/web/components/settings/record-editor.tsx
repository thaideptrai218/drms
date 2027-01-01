'use client';

import { useParams, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { ScreenHeader } from '@/components/ui/screen-header';
import { apiSend } from '@/lib/api-client';
import { useSession } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

interface RecordEditorProps<Item> {
  path: string;
  api: string;
  schema: z.ZodType<Item[]>;
  title: string;
  /** `item` is null when creating. `save` stores the input and returns to the list. */
  children: (props: { item: Item | null; readOnly: boolean; save: (input: object) => Promise<void> }) => ReactNode;
}

/** Finds the record named in the address, then shows its form. Lists are short, so the list is the source. */
export function RecordEditor<Item extends { id: string; version: number }>({ path, api, schema, title, children }: RecordEditorProps<Item>) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { me } = useSession();
  const { data, error, retry } = useResource(api, schema);
  const isNew = id === 'moi';
  const item = data?.find((candidate) => candidate.id === id) ?? null;

  if (!data || (!isNew && !item)) {
    return (
      <>
        <ScreenHeader title={title} back={path} />
        <div className="scroll pad" aria-busy={!data && !error}>
          {error && <Notice icon="warn">{error}</Notice>}
          {data && <Notice icon="warn">Không tìm thấy mục này. Quay lại danh sách rồi chọn lại.</Notice>}
        </div>
        {error && (
          <div className="dock">
            <Button onClick={retry}>Thử lại</Button>
          </div>
        )}
      </>
    );
  }
  const save = async (input: object) => {
    if (item) await apiSend('PUT', `${api}/${id}`, { ...input, version: item.version });
    else await apiSend('POST', api, input);
    router.replace(path);
  };
  return children({ item, readOnly: me.role !== 'admin', save });
}
