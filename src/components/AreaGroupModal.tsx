"use client";

import { App, Form, Input, Modal } from "antd";
import { ApiError } from "@/api/client";
import { optionalMark } from "@/components/formMark";
import { CODE_PATTERN } from "@/lib/location";
import { useCreateAreaGroup, type AreaGroup } from "@/lib/queries";

type Values = { code: string; name: string };

/** Form tambah grup area. Dipakai di halaman grup area dan langsung dari form lokasi. */
export function AreaGroupModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (g: AreaGroup) => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const create = useCreateAreaGroup();

  async function submit() {
    const values = await form.validateFields().catch(() => null);
    if (!values) return; // error validasi sudah tampil di form
    try {
      const g = await create.mutateAsync({ code: values.code.trim().toUpperCase(), name: values.name.trim() });
      message.success(`Grup area ${g.code} dibuat`);
      form.resetFields();
      onCreated?.(g);
      onClose();
    } catch (e) {
      if (e instanceof ApiError) {
        const field = e.code === "invalid_name" ? "name" : e.code.startsWith("invalid_code") || e.code === "code_taken" ? "code" : null;
        if (field) form.setFields([{ name: field, errors: [e.message] }]);
        else message.error(e.message);
      }
    }
  }

  return (
    <Modal
      title="Tambah grup area"
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText="Simpan"
      confirmLoading={create.isPending}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" requiredMark={optionalMark} preserve={false}>
        <Form.Item
          name="code"
          label="Kode"
          normalize={(v: string) => v?.toUpperCase()}
          rules={[
            { required: true, message: "Kode wajib diisi" },
            { pattern: CODE_PATTERN, message: "2-40 karakter: huruf besar, angka, _ atau -" },
          ]}
          extra="Contoh: KEPANJEN, MALANG-SELATAN"
        >
          <Input className="mono" maxLength={40} autoFocus />
        </Form.Item>
        <Form.Item name="name" label="Nama" rules={[{ required: true, whitespace: true, message: "Nama wajib diisi" }]}>
          <Input maxLength={120} placeholder="Wilayah Kepanjen" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
