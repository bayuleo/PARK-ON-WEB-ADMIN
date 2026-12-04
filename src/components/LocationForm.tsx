"use client";

import { PlusOutlined, WarningOutlined } from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Row,
  Segmented,
  Select,
  Slider,
  Space,
  Typography,
} from "antd";
import { useState } from "react";
import { ApiError } from "@/api/client";
import { optionalMark } from "@/components/formMark";
import type { LatLng } from "@/lib/coords";
import { CODE_PATTERN, KIND_LABEL, KIND_SHORT, STATUS_META } from "@/lib/location";
import { useAreaGroups, type Location } from "@/lib/queries";
import { useCan } from "@/lib/useCan";
import { AreaGroupModal } from "./AreaGroupModal";
import { CoordinateField } from "./CoordinateField";

type FormValues = {
  code: string;
  name: string;
  kind: Location["kind"];
  area_group_id: string | null;
  status: Location["status"];
  capacity_2w: number | null;
  capacity_4w: number | null;
  geofence_m: number;
  coords: LatLng | null;
};

function toForm(l?: Location): FormValues {
  return {
    code: l?.code ?? "",
    name: l?.name ?? "",
    kind: l?.kind ?? "tju",
    area_group_id: l?.area_group_id ?? null,
    status: l?.status ?? "active",
    capacity_2w: l?.capacity_2w ?? 0,
    capacity_4w: l?.capacity_4w ?? 0,
    geofence_m: l?.geofence_m ?? 100,
    coords: typeof l?.lat === "number" && typeof l?.lng === "number" ? { lat: l.lat, lng: l.lng } : null,
  };
}

function fromForm(v: FormValues): Location {
  return {
    code: v.code.trim().toUpperCase(),
    name: v.name.trim(),
    kind: v.kind,
    area_group_id: v.area_group_id || null,
    status: v.status,
    capacity_2w: v.capacity_2w ?? 0,
    capacity_4w: v.capacity_4w ?? 0,
    geofence_m: v.geofence_m,
    lat: v.coords?.lat ?? null,
    lng: v.coords?.lng ?? null,
  };
}

/** Kode error backend (org.Location.normalize, locationErr) -> field form. */
const ERROR_FIELD: Record<string, keyof FormValues> = {
  invalid_code: "code",
  code_taken: "code",
  invalid_name: "name",
  invalid_kind: "kind",
  invalid_status: "status",
  invalid_capacity: "capacity_2w",
  invalid_geofence: "geofence_m",
  invalid_coordinates: "coords",
  invalid_area_group: "area_group_id",
};

export function LocationForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  submitting,
}: {
  initial?: Location;
  submitLabel: string;
  onSubmit: (l: Location) => Promise<unknown>;
  onCancel?: () => void;
  submitting?: boolean;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const groups = useAreaGroups();
  const canWrite = useCan("masterWrite");
  const [groupModal, setGroupModal] = useState(false);
  const [dirty, setDirty] = useState(false);
  const coords = Form.useWatch("coords", form);
  const radius = Form.useWatch("geofence_m", form);

  async function finish(values: FormValues) {
    try {
      await onSubmit(fromForm(values));
      setDirty(false);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      const field = ERROR_FIELD[e.code];
      if (field) {
        form.setFields([{ name: field, errors: [e.message] }]);
        form.scrollToField(field, { block: "center" });
      } else {
        message.error(e.message);
      }
    }
  }

  return (
    <Form<FormValues>
      form={form}
      layout="vertical"
      initialValues={toForm(initial)}
      onFinish={finish}
      onValuesChange={() => setDirty(true)}
      requiredMark={optionalMark}
      disabled={!canWrite || submitting}
      scrollToFirstError
    >
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={11}>
          <Card title="Data lokasi">
            <Row gutter={16}>
              <Col xs={24} sm={10}>
                <Form.Item
                  name="code"
                  label="Kode"
                  normalize={(v: string) => v?.toUpperCase()}
                  rules={[
                    { required: true, message: "Kode wajib diisi" },
                    { pattern: CODE_PATTERN, message: "2-40 karakter: huruf besar, angka, _ atau -" },
                  ]}
                >
                  <Input className="mono" maxLength={40} placeholder="LOC-ALUNALUN" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={14}>
                <Form.Item
                  name="name"
                  label="Nama lokasi"
                  rules={[{ required: true, whitespace: true, message: "Nama wajib diisi" }]}
                >
                  <Input maxLength={120} placeholder="Alun-alun Kepanjen sisi utara" />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item name="kind" label="Jenis lokasi" rules={[{ required: true }]}>
              <Segmented
                block
                options={(Object.keys(KIND_LABEL) as Location["kind"][]).map((k) => ({
                  value: k,
                  label: <span title={KIND_LABEL[k]}>{k === "tju" ? "Tepi jalan (TJU)" : KIND_SHORT[k]}</span>,
                }))}
              />
            </Form.Item>

            <Form.Item label="Grup area" extra="Pengelompokan wilayah untuk laporan dan tarif lintas area.">
              <Space.Compact style={{ width: "100%" }}>
                <Form.Item name="area_group_id" noStyle>
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    placeholder="Tanpa grup"
                    loading={groups.isPending}
                    options={(groups.data ?? []).map((g) => ({ value: g.id!, label: `${g.code} — ${g.name}` }))}
                  />
                </Form.Item>
                {canWrite && (
                  <Button icon={<PlusOutlined />} onClick={() => setGroupModal(true)}>
                    Grup baru
                  </Button>
                )}
              </Space.Compact>
            </Form.Item>

            <Row gutter={16}>
              <Col xs={12}>
                <Form.Item name="capacity_2w" label="Kapasitas motor">
                  <InputNumber min={0} max={100000} precision={0} style={{ width: "100%" }} addonAfter="slot" />
                </Form.Item>
              </Col>
              <Col xs={12}>
                <Form.Item name="capacity_4w" label="Kapasitas mobil">
                  <InputNumber min={0} max={100000} precision={0} style={{ width: "100%" }} addonAfter="slot" />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item name="status" label="Status" rules={[{ required: true }]}>
              <Select
                options={(Object.keys(STATUS_META) as Location["status"][]).map((s) => ({
                  value: s,
                  label: STATUS_META[s].label,
                }))}
              />
            </Form.Item>
          </Card>
        </Col>

        <Col xs={24} xl={13}>
          <Card title="Titik dan radius presensi">
            {!coords && (
              <Alert
                type="warning"
                showIcon
                icon={<WarningOutlined />}
                style={{ marginBottom: 12 }}
                message="Titik belum diisi"
                description="Tanpa koordinat, jukir tidak bisa presensi di lokasi ini."
              />
            )}
            <Form.Item name="coords" noStyle>
              <CoordinateField radius={radius} readOnly={!canWrite} />
            </Form.Item>
            <Divider style={{ margin: "16px 0" }} />
            <Form.Item label="Radius presensi (geofence)" style={{ marginBottom: 0 }}>
              <Row gutter={12} align="middle">
                <Col flex="auto">
                  <Form.Item name="geofence_m" noStyle>
                    <Slider min={10} max={500} step={5} tooltip={{ formatter: (v) => `${v} m` }} />
                  </Form.Item>
                </Col>
                <Col flex="140px">
                  <Form.Item
                    name="geofence_m"
                    noStyle
                    rules={[{ required: true, type: "number", min: 10, max: 5000, message: "10-5000 meter" }]}
                  >
                    <InputNumber min={10} max={5000} precision={0} addonAfter="m" style={{ width: "100%" }} />
                  </Form.Item>
                </Col>
              </Row>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Jukir hanya bisa clock-in di dalam radius ini. Bawaan 100 m (Manual V2); maksimal 5000 m.
              </Typography.Text>
            </Form.Item>
          </Card>
        </Col>
      </Row>

      {canWrite && (
        <div
          style={{
            position: "sticky",
            bottom: 0,
            marginTop: 20,
            padding: "12px 0",
            background: "linear-gradient(transparent, #f4f6f5 30%)",
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
          }}
        >
          {onCancel && <Button onClick={onCancel}>Batal</Button>}
          <Button type="primary" htmlType="submit" loading={submitting} disabled={initial && !dirty}>
            {submitLabel}
          </Button>
        </div>
      )}

      <AreaGroupModal
        open={groupModal}
        onClose={() => setGroupModal(false)}
        onCreated={(g) => {
          form.setFieldValue("area_group_id", g.id);
          setDirty(true);
        }}
      />
    </Form>
  );
}
