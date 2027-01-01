'use client';

import { ROLE_LABEL, userSchema } from '@drms/shared';
import { RecordList } from '@/components/settings/record-list';

const schema = userSchema.array();

export default function UsersPage() {
  return (
    <RecordList
      title="Tài khoản"
      path="/cai-dat/tai-khoan"
      api="/users"
      schema={schema}
      addLabel="Thêm tài khoản"
      empty="Chưa có tài khoản nào."
      row={(user) => ({
        title: user.name,
        detail: `${ROLE_LABEL[user.role]}, ${user.username}`,
        warning: user.active ? undefined : 'Đã khóa',
      })}
    />
  );
}
