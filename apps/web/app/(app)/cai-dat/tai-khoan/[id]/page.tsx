'use client';

import { createUserSchema, TRIP_STATUS, tripListSchema, updateUserSchema, type User, userSchema } from '@drms/shared';
import Link from 'next/link';
import { Choice, Switch } from '@/components/form/choice';
import { Field } from '@/components/form/field';
import { FormScreen } from '@/components/form/form-screen';
import { RecordEditor } from '@/components/settings/record-editor';
import { Icon } from '@/components/ui/icon';
import { useSession } from '@/lib/session';
import { useForm } from '@/lib/use-form';
import { useResource } from '@/lib/use-resource';

const schema = userSchema.array();
const editSchema = updateUserSchema.omit({ version: true });
const LIST = '/cai-dat/tai-khoan';
const ROLE_OPTIONS: { value: User['role']; label: string; hint: string }[] = [
  { value: 'driver', label: 'Tài xế', hint: 'Tạo chuyến của mình và đi giao' },
  { value: 'warehouse', label: 'Kho', hint: 'Nhập hóa đơn, soạn mọi chuyến chưa đi' },
  { value: 'admin', label: 'Quản trị', hint: 'Làm được mọi việc, quản lý tài khoản' },
];

export default function UserPage() {
  return (
    <RecordEditor path={LIST} api="/users" schema={schema} title="Tài khoản">
      {({ item, ...props }) => (item ? <EditUser user={item} {...props} /> : <NewUser {...props} />)}
    </RecordEditor>
  );
}

interface FormProps {
  readOnly: boolean;
  save: (input: object) => Promise<void>;
}

function NewUser({ save, readOnly }: FormProps) {
  const { values, set, text, form } = useForm({
    initial: { username: '', name: '', password: '', role: 'driver' as User['role'] },
    schema: createUserSchema,
    toInput: (input) => input,
    submit: save,
  });
  return (
    <FormScreen title="Thêm tài khoản" back={LIST} submitLabel="Tạo tài khoản" form={form} readOnly={readOnly}>
      <Field {...text('name')} label="Họ tên" autoComplete="off" />
      <Field
        {...text('username')}
        label="Tên đăng nhập"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint="Chữ không dấu, số, dấu chấm. Ví dụ: dung.nv"
      />
      <Field {...text('password')} label="Mật khẩu" type="password" autoComplete="new-password" hint="Ít nhất 8 ký tự. Người dùng tự đổi sau trong Cài đặt." />
      <Choice label="Vai trò" value={values.role} options={ROLE_OPTIONS} onValue={(role) => set('role', role)} />
    </FormScreen>
  );
}

function EditUser({ user, save, readOnly }: FormProps & { user: User }) {
  const { me } = useSession();
  const isMe = me.id === user.id;
  const { values, set, text, form } = useForm({
    initial: { name: user.name, role: user.role, active: user.active },
    schema: editSchema,
    toInput: (input) => input,
    submit: save,
  });
  return (
    <FormScreen title={user.name} subtitle={user.username} back={LIST} submitLabel="Lưu tài khoản" form={form} readOnly={readOnly}>
      <Field {...text('name')} label="Họ tên" autoComplete="off" />
      <Choice label="Vai trò" value={values.role} options={ROLE_OPTIONS} onValue={(role) => set('role', role)} disabled={isMe} />
      <Switch
        label="Được đăng nhập"
        hint={isMe ? 'Không tự khóa tài khoản của mình được' : 'Bỏ chọn rồi lưu: bị đăng xuất khỏi mọi máy ngay'}
        checked={values.active}
        onValue={(active) => set('active', active)}
        disabled={isMe}
      />
      <OpenTrips userId={user.id} />
      {!readOnly && !isMe && (
        <div className="set">
          <Link href={`${LIST}/${user.id}/mat-khau`}>
            <Icon name="lock" />
            <h3 className="g">Đặt lại mật khẩu</h3>
            <Icon name="next" />
          </Link>
        </div>
      )}
    </FormScreen>
  );
}

/** Someone who leaves must not keep invoices that nobody else can take. */
function OpenTrips({ userId }: { userId: string }) {
  const { data } = useResource(`/trips?assigneeId=${userId}`, tripListSchema);
  if (!data?.open.length) return null;
  return (
    <section style={{ display: 'grid', gap: 10 }}>
      <h2>Đang giữ {data.open.length} chuyến</h2>
      <p className="mut">Trước khi khóa tài khoản, đổi người giao hoặc hủy các chuyến này.</p>
      <div className="set">
        {data.open.map(({ id, name, status }) => (
          <Link key={id} href={`/chuyen/${id}`}>
            <span className="g">
              <h3>{name}</h3>
              <span className="s mut ln">{TRIP_STATUS[status]}</span>
            </span>
            <Icon name="next" />
          </Link>
        ))}
      </div>
    </section>
  );
}
