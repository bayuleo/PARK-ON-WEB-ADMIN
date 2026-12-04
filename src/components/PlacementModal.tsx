"use client";

import { WarningOutlined } from "@ant-design/icons";
import { Alert, App, Col, DatePicker, Form, Modal, Row, Select, TimePicker, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { ApiError } from "@/api/client";
import { optionalMark } from "@/components/formMark";
import { hasCoordinates } from "@/lib/location";
import { useCreatePlacement, useEmployees, useLocations } from "@/lib/queries";
import { POSITION_LABEL } from "@/lib/staff";

type Values = {
  employee_id: string;
  location_id: string;
  shift: [Dayjs, Dayjs];
  valid_from: Dayjs;
  valid_to?: Dayjs | null;
};

const SHIFT_PRESETS: { label: string; start: string; end: string }[] = [
  { label: "Pagi 06–14", start: "06:00", end: "14:00" },
  { label: "Siang 14–22", start: "14:00", end: "22:00" },
  { label: "Malam 22–06", start: "22:00", end: "06:00" },
];

const t = (hhmm: string) => dayjs(`2000-01-01T${hhmm}`);

/** Tempatkan petugas di lokasi + shift. `employeeId`/`locationId` mengunci pilihan. */
export function PlacementModal({
  open,
  onClose,
  employeeId,
  locationId,
}: {
  open: boolean;
  onClose: () => void;
  employeeId?: string;
  locationId?: string;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const create = useCreatePlacement();
  const employees = useEmployees(open);
  const locations = useLocations();
  const locId = Form.useWatch("location_id", form);
  const loc = locations.data?.find((l) => l.id === locId);

  async function submit() {
    const v = await form.validateFields().catch(() => null);
    if (!v) return; // error validasi sudah tampil di form
    try {
      await create.mutateAsync({
        employee_id: v.employee_id,
        location_id: v.location_id,
        shift_start: v.shift[0].format("HH:mm"),
        shift_end: v.shift[1].format("HH:mm"),
        valid_from: v.valid_from.format("YYYY-MM-DD"),
        valid_to: v.valid_to ? v.valid_to.format("YYYY-MM-DD") : null,
      });
      message.success("Penempatan disimpan");
      onClose();
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      const field =
        e.code === "invalid_shift"
          ? "shift"
          : e.code === "invalid_date"
            ? "valid_to"
            : e.code === "invalid_employee"
              ? "employee_id"
              : e.code === "invalid_location"
                ? "location_id"
                : null;
      if (field) form.setFields([{ name: field, errors: [e.message] }]);
      else message.error(e.message);
    }
  }

  return (
    <Modal
      title="Tempatkan petugas"
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText="Simpan"
      confirmLoading={create.isPending}
      destroyOnHidden
      width={560}
    >
      <Form<Values>
        form={form}
        layout="vertical"
        requiredMark={optionalMark}
        preserve={false}
        initialValues={{
          employee_id: employeeId,
          location_id: locationId,
          shift: [t("06:00"), t("14:00")],
          valid_from: dayjs(),
        }}
      >
        <Form.Item name="employee_id" label="Petugas" rules={[{ required: true, message: "Pilih petugas" }]}>
          <Select
            showSearch
            disabled={!!employeeId}
            optionFilterProp="label"
            loading={employees.isPending}
            placeholder="Cari nama"
            options={(employees.data ?? [])
              .filter((e) => e.status !== "inactive" || e.id === employeeId)
              .map((e) => ({ value: e.id!, label: `${e.full_name} · ${POSITION_LABEL[e.position!]}` }))}
          />
        </Form.Item>
        <Form.Item name="location_id" label="Lokasi" rules={[{ required: true, message: "Pilih lokasi" }]}>
          <Select
            showSearch
            disabled={!!locationId}
            optionFilterProp="label"
            loading={locations.isPending}
            placeholder="Cari kode atau nama"
            options={(locations.data ?? [])
              .filter((l) => l.status !== "inactive" || l.id === locationId)
              .map((l) => ({ value: l.id!, label: `${l.code} — ${l.name}` }))}
          />
        </Form.Item>
        {loc && !hasCoordinates(loc) && (
          <Alert
            type="warning"
            showIcon
            icon={<WarningOutlined />}
            style={{ marginBottom: 16 }}
            message="Lokasi ini belum punya titik koordinat, jadi petugas belum bisa presensi di sana."
          />
        )}
        <Form.Item
          name="shift"
          label="Shift"
          rules={[
            { required: true, message: "Isi jam shift" },
            {
              validator: (_, v?: [Dayjs, Dayjs]) =>
                !v || v[0].format("HH:mm") !== v[1].format("HH:mm")
                  ? Promise.resolve()
                  : Promise.reject(new Error("Jam mulai dan selesai tidak boleh sama")),
            },
          ]}
          extra={
            <span>
              Pilihan cepat:{" "}
              {SHIFT_PRESETS.map((p, i) => (
                <span key={p.label}>
                  {i > 0 && " · "}
                  <Typography.Link onClick={() => form.setFieldValue("shift", [t(p.start), t(p.end)])}>
                    {p.label}
                  </Typography.Link>
                </span>
              ))}
              . Shift boleh melewati tengah malam.
            </span>
          }
        >
          <TimePicker.RangePicker
            format="HH:mm"
            minuteStep={15}
            order={false}
            needConfirm={false}
            style={{ width: "100%" }}
          />
        </Form.Item>
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="valid_from" label="Mulai tanggal" rules={[{ required: true, message: "Wajib diisi" }]}>
              <DatePicker format="D MMM YYYY" style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="valid_to"
              label="Sampai tanggal"
              dependencies={["valid_from"]}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_, v?: Dayjs | null) =>
                    !v || !v.isBefore(getFieldValue("valid_from"), "day")
                      ? Promise.resolve()
                      : Promise.reject(new Error("Tidak boleh sebelum tanggal mulai")),
                }),
              ]}
            >
              <DatePicker format="D MMM YYYY" style={{ width: "100%" }} placeholder="Tanpa batas" />
            </Form.Item>
          </Col>
        </Row>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Penempatan belum bisa diubah atau dihentikan dari web admin; isi &quot;sampai tanggal&quot; jika sudah
          diketahui.
        </Typography.Text>
      </Form>
    </Modal>
  );
}
