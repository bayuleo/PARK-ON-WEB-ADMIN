"use client";

import { Alert, App, DatePicker, Form, Input, Modal, Select, Switch, Typography } from "antd";
import type { Dayjs } from "dayjs";
import { ApiError } from "@/api/client";
import { optionalMark } from "@/components/formMark";
import { toE164 } from "@/lib/phone";
import { useCreateEmployee, type Employee } from "@/lib/queries";
import { POSITION_LABEL, POSITION_LOGIN, POSITIONS, type Position } from "@/lib/staff";

type Values = {
  full_name: string;
  phone?: string;
  position: Position;
  joined_on?: Dayjs | null;
  with_login: boolean;
  initial_password?: string;
};

const ERROR_FIELD: Record<string, keyof Values> = {
  invalid_name: "full_name",
  invalid_position: "position",
  invalid_phone: "phone",
  phone_required: "phone",
  account_exists: "phone",
  invalid_date: "joined_on",
  weak_password: "initial_password",
};

export function EmployeeModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (e: Employee) => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const create = useCreateEmployee();
  const withLogin = Form.useWatch("with_login", form);
  const position = (Form.useWatch("position", form) ?? "jukir") as Position;

  async function submit() {
    const v = await form.validateFields().catch(() => null);
    if (!v) return; // error validasi sudah tampil di form
    try {
      const e = await create.mutateAsync({
        full_name: v.full_name.trim(),
        phone: v.phone ? (toE164(v.phone) ?? v.phone) : undefined,
        position: v.position,
        joined_on: v.joined_on ? v.joined_on.format("YYYY-MM-DD") : undefined,
        initial_password: v.with_login ? v.initial_password : undefined,
      });
      message.success(`${e.full_name} ditambahkan${e.has_login ? " beserta akun login" : ""}`);
      form.resetFields();
      onCreated?.(e);
      onClose();
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      const field = ERROR_FIELD[err.code];
      if (field) form.setFields([{ name: field, errors: [err.message] }]);
      else message.error(err.message);
    }
  }

  return (
    <Modal
      title="Tambah pegawai"
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText="Simpan"
      confirmLoading={create.isPending}
      destroyOnHidden
      width={520}
    >
      <Form<Values>
        form={form}
        layout="vertical"
        requiredMark={optionalMark}
        preserve={false}
        initialValues={{ position: "jukir", with_login: false }}
      >
        <Form.Item
          name="full_name"
          label="Nama lengkap"
          rules={[{ required: true, whitespace: true, message: "Nama wajib diisi" }]}
        >
          <Input maxLength={120} autoFocus />
        </Form.Item>
        <Form.Item name="position" label="Jabatan" rules={[{ required: true }]}>
          <Select options={POSITIONS.map((p) => ({ value: p, label: POSITION_LABEL[p] }))} />
        </Form.Item>
        <Form.Item
          name="phone"
          label="Nomor HP"
          dependencies={["with_login"]}
          rules={[
            ({ getFieldValue }) => ({ required: getFieldValue("with_login"), message: "Akun login memakai nomor HP" }),
            {
              validator: (_, v: string) =>
                !v || toE164(v) ? Promise.resolve() : Promise.reject(new Error("Nomor HP tidak valid")),
            },
          ]}
          extra="Boleh ditulis 0812…, otomatis diubah ke +62."
        >
          <Input inputMode="tel" placeholder="0812-3456-7890" />
        </Form.Item>
        <Form.Item name="joined_on" label="Tanggal bergabung">
          <DatePicker format="D MMM YYYY" style={{ width: "100%" }} />
        </Form.Item>

        <Form.Item name="with_login" label="Buat akun login sekarang" valuePropName="checked" style={{ marginBottom: 8 }}>
          <Switch />
        </Form.Item>
        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
          {POSITION_LABEL[position]}: {POSITION_LOGIN[position]}. Akun hanya bisa dibuat saat menambah pegawai.
        </Typography.Paragraph>
        {withLogin && (
          <>
            <Form.Item
              name="initial_password"
              label="Password awal"
              rules={[
                { required: true, message: "Password wajib diisi" },
                { min: 8, message: "Minimal 8 karakter" },
              ]}
            >
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            <Alert
              type="info"
              showIcon
              message="Sampaikan password ini langsung ke petugas. Password tidak bisa dilihat lagi setelah disimpan."
            />
          </>
        )}
      </Form>
    </Modal>
  );
}
