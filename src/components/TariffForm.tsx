"use client";

import {
  Alert,
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Radio,
  Row,
  Select,
  Space,
  Typography,
} from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { ApiError } from "@/api/client";
import { optionalMark } from "@/components/formMark";
import { CODE_PATTERN } from "@/lib/location";
import {
  ALLOWED_MOMENTS,
  MOMENT_LABEL,
  SCHEME_META,
  SCHEMES,
  VEHICLE_LABEL,
  VEHICLE_TYPES,
  usesGrace,
  usesPeriod,
  type ChargeMoment,
  type Scheme,
  type TariffPlan,
  type TariffPlanInput,
  type VehicleType,
} from "@/lib/tariff";
import { RupiahInput } from "./RupiahInput";
import { TariffPreview } from "./TariffPreview";

type FormValues = {
  code: string;
  name: string;
  vehicle_type: VehicleType;
  scheme: Scheme;
  charge_moment: ChargeMoment;
  base_amount: number | null;
  next_hour_amount: number | null;
  max_daily_amount: number | null;
  grace_minutes: number | null;
  period_minutes: number | null;
  max_uses: number | null;
  start: "now" | "schedule";
  valid_from: Dayjs | null;
};

const PERIOD_PRESETS = [
  { label: "6 jam", value: 360 },
  { label: "12 jam", value: 720 },
  { label: "24 jam", value: 1440 },
];

/** Kode error backend (tariff.normalize, CreateVersion) -> field form. */
const ERROR_FIELD: Record<string, keyof FormValues> = {
  invalid_code: "code",
  code_taken: "code",
  invalid_name: "name",
  invalid_vehicle_type: "vehicle_type",
  vehicle_type_changed: "vehicle_type",
  invalid_scheme: "scheme",
  invalid_charge_moment: "charge_moment",
  invalid_amount: "base_amount",
  invalid_grace: "grace_minutes",
  invalid_period: "period_minutes",
  invalid_max_uses: "max_uses",
  backdated: "valid_from",
  invalid_valid_from: "valid_from",
};

function toForm(p?: TariffPlan, mustSchedule?: boolean): FormValues {
  return {
    code: p?.code ?? "",
    name: p?.name ?? "",
    vehicle_type: p?.vehicle_type ?? "motor",
    scheme: p?.scheme ?? "flat",
    charge_moment: p?.charge_moment ?? "tap_in",
    base_amount: p?.base_amount ?? null,
    next_hour_amount: p?.next_hour_amount ?? null,
    max_daily_amount: p?.max_daily_amount ?? null,
    grace_minutes: p?.grace_minutes ?? 5,
    period_minutes: p?.period_minutes ?? 1440,
    max_uses: p?.max_uses ?? null,
    start: mustSchedule ? "schedule" : "now",
    valid_from: null,
  };
}

function fromForm(v: FormValues): TariffPlanInput {
  const s = v.scheme;
  return {
    code: v.code?.trim().toUpperCase() || undefined,
    name: v.name.trim(),
    vehicle_type: v.vehicle_type,
    scheme: s,
    charge_moment: v.charge_moment,
    base_amount: v.base_amount ?? 0,
    // Field yang tidak dipakai skema harus kosong, kalau tidak backend menolak.
    next_hour_amount: s === "progressive" ? (v.next_hour_amount ?? 0) : undefined,
    max_daily_amount: s === "progressive" && v.max_daily_amount != null ? v.max_daily_amount : undefined,
    grace_minutes: usesGrace(s) ? (v.grace_minutes ?? 0) : 0,
    period_minutes: usesPeriod(s) ? (v.period_minutes ?? undefined) : undefined,
    max_uses: s === "ticket_qr" && v.max_uses ? v.max_uses : undefined,
    valid_from: v.start === "schedule" && v.valid_from ? v.valid_from.second(0).millisecond(0).toISOString() : undefined,
  };
}

export function TariffForm({
  mode,
  base,
  submitting,
  onSubmit,
  onCancel,
}: {
  /** create: kode tarif baru (versi 1). version: versi baru dari `base`. */
  mode: "create" | "version";
  /** Versi terbaru (mode version), dipakai sebagai isi awal dan batas valid_from. */
  base?: TariffPlan;
  submitting?: boolean;
  onSubmit: (input: TariffPlanInput) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const minFrom = mode === "version" && base?.valid_from ? dayjs(base.valid_from) : null;
  // Versi terbaru masih terjadwal: versi baru harus setelah itu, jadi "sekarang" tidak bisa.
  const mustSchedule = !!minFrom && minFrom.isAfter(dayjs());

  const v = Form.useWatch([], form) as Partial<FormValues> | undefined;
  const scheme = (v?.scheme ?? base?.scheme ?? "flat") as Scheme;
  const moments = ALLOWED_MOMENTS[scheme];

  async function finish(values: FormValues) {
    try {
      await onSubmit(fromForm(values));
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      const field = ERROR_FIELD[e.code];
      if (field) {
        form.setFields([{ name: field, errors: [e.message] }]);
        form.scrollToField(field, { block: "center" });
      } else message.error(e.message);
    }
  }

  return (
    <Form<FormValues>
      form={form}
      layout="vertical"
      initialValues={toForm(base, mustSchedule)}
      onFinish={finish}
      requiredMark={optionalMark}
      disabled={submitting}
      onValuesChange={(changed: Partial<FormValues>) => {
        // Momen potong mengikuti skema bila pilihan lama tidak berlaku.
        if (changed.scheme) {
          const allowed = ALLOWED_MOMENTS[changed.scheme];
          if (!allowed.includes(form.getFieldValue("charge_moment"))) form.setFieldValue("charge_moment", allowed[0]);
        }
      }}
      scrollToFirstError
    >
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={14}>
          <Card title={mode === "create" ? "Data tarif" : `Versi baru untuk ${base?.code}`}>
            {mode === "version" && (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message={`Versi ${base?.version} tidak diubah. Versi baru menggantikannya mulai waktu berlaku di bawah; sesi yang masuk sebelum itu tetap memakai versi lama.`}
              />
            )}
            <Row gutter={16}>
              {mode === "create" && (
                <Col xs={24} sm={10}>
                  <Form.Item
                    name="code"
                    label="Kode tarif"
                    normalize={(x: string) => x?.toUpperCase()}
                    rules={[
                      { required: true, message: "Kode wajib diisi" },
                      { pattern: CODE_PATTERN, message: "2-40 karakter: huruf besar, angka, _ atau -" },
                    ]}
                    extra="Tidak bisa diubah. Contoh: MOTOR-TJU"
                  >
                    <Input className="mono" maxLength={40} />
                  </Form.Item>
                </Col>
              )}
              <Col xs={24} sm={mode === "create" ? 14 : 24}>
                <Form.Item name="name" label="Nama" rules={[{ required: true, whitespace: true, message: "Nama wajib diisi" }]}>
                  <Input maxLength={120} placeholder="Motor tepi jalan umum" />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col xs={24} sm={10}>
                <Form.Item
                  name="vehicle_type"
                  label="Jenis kendaraan"
                  rules={[{ required: true }]}
                  extra={mode === "version" ? "Tetap sama di semua versi." : undefined}
                >
                  <Select
                    disabled={mode === "version"}
                    options={VEHICLE_TYPES.map((t) => ({ value: t, label: VEHICLE_LABEL[t] }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={14}>
                <Form.Item name="scheme" label="Skema" rules={[{ required: true }]} extra={SCHEME_META[scheme].help}>
                  <Select options={SCHEMES.map((s) => ({ value: s, label: SCHEME_META[s].label }))} />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col xs={24} sm={scheme === "progressive" ? 8 : 12}>
                <Form.Item
                  name="base_amount"
                  label={
                    scheme === "progressive" ? "Jam pertama" : scheme === "lost_ticket" ? "Nominal denda" : "Nominal"
                  }
                  rules={[{ required: true, message: "Wajib diisi" }]}
                >
                  <RupiahInput />
                </Form.Item>
              </Col>
              {scheme === "progressive" && (
                <>
                  <Col xs={12} sm={8}>
                    <Form.Item
                      name="next_hour_amount"
                      label="Per jam berikutnya"
                      rules={[{ required: true, message: "Wajib diisi" }]}
                    >
                      <RupiahInput />
                    </Form.Item>
                  </Col>
                  <Col xs={12} sm={8}>
                    <Form.Item
                      name="max_daily_amount"
                      label="Maks per 24 jam"
                      dependencies={["base_amount"]}
                      rules={[
                        ({ getFieldValue }) => ({
                          validator: (_, val) =>
                            val == null || val >= (getFieldValue("base_amount") ?? 0)
                              ? Promise.resolve()
                              : Promise.reject(new Error("Tidak boleh lebih kecil dari jam pertama")),
                        }),
                      ]}
                    >
                      <RupiahInput placeholder="Tanpa batas" />
                    </Form.Item>
                  </Col>
                </>
              )}
              {usesGrace(scheme) && (
                <Col xs={24} sm={scheme === "progressive" ? 8 : 12}>
                  <Form.Item
                    name="grace_minutes"
                    label="Toleransi putar balik"
                    extra="Parkir selama ini atau kurang tidak dikenai biaya."
                  >
                    <InputNumber min={0} max={120} precision={0} addonAfter="menit" style={{ width: "100%" }} />
                  </Form.Item>
                </Col>
              )}
            </Row>

            {usesPeriod(scheme) && (
              <Row gutter={16}>
                <Col xs={24} sm={14}>
                  <Form.Item label="Periode berlaku" required>
                    <Form.Item
                      name="period_minutes"
                      noStyle
                      rules={[{ required: true, type: "number", min: 1, max: 10080, message: "1-10080 menit (maks 7 hari)" }]}
                    >
                      <InputNumber min={1} max={10080} precision={0} addonAfter="menit" style={{ width: "100%" }} />
                    </Form.Item>
                    <Space size={4} style={{ marginTop: 6 }}>
                      {PERIOD_PRESETS.map((p) => (
                        <Button key={p.value} size="small" onClick={() => form.setFieldValue("period_minutes", p.value)}>
                          {p.label}
                        </Button>
                      ))}
                    </Space>
                  </Form.Item>
                </Col>
                {scheme === "ticket_qr" && (
                  <Col xs={24} sm={10}>
                    <Form.Item name="max_uses" label="Maks pemakaian karcis" extra="Kosong = tanpa batas selama periode.">
                      <InputNumber min={1} precision={0} addonAfter="kali" style={{ width: "100%" }} />
                    </Form.Item>
                  </Col>
                )}
              </Row>
            )}

            <Form.Item name="charge_moment" label="Saldo dipotong" rules={[{ required: true }]}>
              <Radio.Group
                optionType="button"
                options={moments.map((m) => ({ value: m, label: MOMENT_LABEL[m] }))}
              />
            </Form.Item>

            <Form.Item label="Mulai berlaku" required style={{ marginBottom: 0 }}>
              <Form.Item name="start" noStyle>
                <Radio.Group
                  options={[
                    { value: "now", label: "Sekarang", disabled: mustSchedule },
                    { value: "schedule", label: "Jadwalkan" },
                  ]}
                />
              </Form.Item>
              {v?.start === "schedule" && (
                <Form.Item
                  name="valid_from"
                  style={{ marginTop: 8 }}
                  rules={[
                    { required: true, message: "Pilih waktu mulai berlaku" },
                    {
                      validator: (_, val: Dayjs | null) => {
                        if (!val) return Promise.resolve();
                        if (!val.isAfter(dayjs())) return Promise.reject(new Error("Tidak boleh di masa lalu"));
                        if (minFrom && !val.isAfter(minFrom))
                          return Promise.reject(
                            new Error(`Harus setelah versi ${base?.version} mulai (${minFrom.format("D MMM YYYY HH:mm")})`),
                          );
                        return Promise.resolve();
                      },
                    },
                  ]}
                  extra={
                    mustSchedule
                      ? `Versi ${base?.version} baru berlaku ${minFrom!.format("D MMM YYYY HH:mm")}, jadi versi baru harus setelahnya.`
                      : "Zona waktu perangkat ini."
                  }
                >
                  <DatePicker
                    showTime={{ format: "HH:mm", minuteStep: 5 }}
                    format="D MMM YYYY HH:mm"
                    disabledDate={(d) => d.isBefore(dayjs().startOf("day")) || (!!minFrom && d.isBefore(minFrom.startOf("day")))}
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              )}
            </Form.Item>
          </Card>
        </Col>

        <Col xs={24} xl={10}>
          <Card title="Contoh biaya">
            <TariffPreview
              rules={{
                scheme,
                base_amount: v?.base_amount ?? 0,
                next_hour_amount: v?.next_hour_amount,
                max_daily_amount: v?.max_daily_amount,
                grace_minutes: usesGrace(scheme) ? v?.grace_minutes : 0,
              }}
              periodMinutes={v?.period_minutes}
            />
            <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 12, marginBottom: 0 }}>
              Angka tarif harus sesuai perda/SK daerah.
            </Typography.Paragraph>
          </Card>
        </Col>
      </Row>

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
        <Button type="primary" htmlType="submit" loading={submitting}>
          {mode === "create" ? "Simpan tarif" : "Simpan versi baru"}
        </Button>
      </div>
    </Form>
  );
}
