"use client";

import { CalculatorOutlined, PlusOutlined } from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Empty,
  Form,
  Modal,
  Radio,
  Row,
  Select,
  Statistic,
  Table,
  Tag,
  Typography,
} from "antd";
import dayjs, { type Dayjs } from "dayjs";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ApiError } from "@/api/client";
import {
  useAssignTariff,
  useLocationTariffs,
  useQuote,
  useTariffs,
  type TariffAssignment,
} from "@/lib/queries";
import {
  SCHEME_META,
  VEHICLE_LABEL,
  VEHICLE_TYPES,
  durationLabel,
  rupiah,
  tariffSummary,
  type TariffPlan,
  type VehicleType,
} from "@/lib/tariff";
import { useCan } from "@/lib/useCan";

const dt = (s?: string | null) => (s ? dayjs(s).format("D MMM YYYY HH:mm") : "—");

/** Penugasan yang berlaku pada waktu `at` dan yang terjadwal berikutnya, per jenis kendaraan. */
function summarize(list: TariffAssignment[], at = Date.now()) {
  const out = {} as Record<VehicleType, { current?: TariffAssignment; next?: TariffAssignment }>;
  for (const vt of VEHICLE_TYPES) {
    const mine = list
      .filter((a) => a.vehicle_type === vt)
      .sort((a, b) => Date.parse(a.valid_from!) - Date.parse(b.valid_from!));
    const past = mine.filter((a) => Date.parse(a.valid_from!) <= at);
    out[vt] = { current: past[past.length - 1], next: mine.find((a) => Date.parse(a.valid_from!) > at) };
  }
  return out;
}

export function LocationTariffs({ locationId }: { locationId: string }) {
  const canWrite = useCan("masterWrite");
  const assignments = useLocationTariffs(locationId);
  const tariffs = useTariffs();
  const [assignFor, setAssignFor] = useState<VehicleType | null>(null);

  const planByCode = useMemo(() => new Map((tariffs.data ?? []).map((t) => [t.code!, t])), [tariffs.data]);
  const summary = useMemo(() => summarize(assignments.data ?? []), [assignments.data]);

  if (assignments.isError) return <Alert type="error" showIcon message={assignments.error.message} />;

  const planLink = (code?: string) => {
    if (!code) return null;
    const p = planByCode.get(code);
    return (
      <div>
        <Link href={`/tarif/${encodeURIComponent(code)}`} className="mono">
          {code}
        </Link>
        {p && (
          <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>
            {SCHEME_META[p.scheme].label} · {tariffSummary(p)}
          </Typography.Text>
        )}
      </div>
    );
  };

  return (
    <>
      <Row gutter={[16, 16]}>
        {VEHICLE_TYPES.map((vt) => {
          const s = summary[vt];
          return (
            <Col xs={24} md={8} key={vt}>
              <Card
                size="small"
                loading={assignments.isPending}
                title={VEHICLE_LABEL[vt]}
                extra={
                  canWrite && (
                    <Button size="small" icon={<PlusOutlined />} onClick={() => setAssignFor(vt)}>
                      Tetapkan
                    </Button>
                  )
                }
                style={{ height: "100%" }}
              >
                {s.current ? (
                  <>
                    {planLink(s.current.plan_code)}
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      sejak {dt(s.current.valid_from)}
                    </Typography.Text>
                  </>
                ) : (
                  <Typography.Text type="warning">Belum ada tarif. Kendaraan ini belum bisa diproses di lokasi ini.</Typography.Text>
                )}
                {s.next && (
                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px dashed #e5e7e6" }}>
                    <Tag color="blue">Terjadwal {dt(s.next.valid_from)}</Tag>
                    {planLink(s.next.plan_code)}
                  </div>
                )}
              </Card>
            </Col>
          );
        })}

        <Col xs={24} xl={14}>
          <Card title="Riwayat penetapan" size="small" styles={{ body: { padding: 0 } }}>
            <Table<TariffAssignment>
              size="small"
              rowKey={(a) => `${a.vehicle_type}-${a.valid_from}`}
              loading={assignments.isPending}
              dataSource={assignments.data}
              pagination={{ pageSize: 10, hideOnSinglePage: true }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Belum pernah ditetapkan" /> }}
              columns={[
                { title: "Mulai", dataIndex: "valid_from", width: 160, render: dt },
                {
                  title: "Kendaraan",
                  dataIndex: "vehicle_type",
                  width: 100,
                  render: (v: VehicleType) => VEHICLE_LABEL[v] ?? v,
                },
                { title: "Tarif", dataIndex: "plan_code", render: (c: string) => planLink(c) },
              ]}
            />
          </Card>
        </Col>
        <Col xs={24} xl={10}>
          <QuoteCard locationId={locationId} assignments={assignments.data ?? []} />
        </Col>
      </Row>

      <AssignModal
        locationId={locationId}
        vehicleType={assignFor}
        plans={tariffs.data ?? []}
        onClose={() => setAssignFor(null)}
      />
    </>
  );
}

type AssignValues = { vehicle_type: VehicleType; plan_code: string; start: "now" | "schedule"; valid_from: Dayjs | null };

function AssignModal({
  locationId,
  vehicleType,
  plans,
  onClose,
}: {
  locationId: string;
  vehicleType: VehicleType | null;
  plans: TariffPlan[];
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<AssignValues>();
  const assign = useAssignTariff(locationId);
  const vt = Form.useWatch("vehicle_type", form) ?? vehicleType;
  const start = Form.useWatch("start", form);

  // Denda karcis hilang tidak bisa ditugaskan sebagai tarif lokasi (backend: invalid_scheme).
  const options = plans
    .filter((p) => p.vehicle_type === vt && p.scheme !== "lost_ticket")
    .map((p) => ({ value: p.code!, label: `${p.code} — ${p.name}`, plan: p }));

  async function submit() {
    const v = await form.validateFields().catch(() => null);
    if (!v) return; // error validasi sudah tampil di form
    try {
      await assign.mutateAsync({
        vehicle_type: v.vehicle_type,
        plan_code: v.plan_code,
        valid_from: v.start === "schedule" && v.valid_from ? v.valid_from.second(0).millisecond(0).toISOString() : undefined,
      });
      message.success(`Tarif ${VEHICLE_LABEL[v.vehicle_type]} ditetapkan`);
      onClose();
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      const field = e.code === "backdated" || e.code === "assignment_exists" ? "valid_from" : "plan_code";
      form.setFields([{ name: field, errors: [e.message] }]);
    }
  }

  return (
    <Modal
      title="Tetapkan tarif lokasi"
      open={!!vehicleType}
      onCancel={onClose}
      onOk={submit}
      okText="Tetapkan"
      confirmLoading={assign.isPending}
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary">
        Penetapan lama tetap tersimpan. Sesi parkir memakai tarif yang berlaku saat kendaraan masuk.
      </Typography.Paragraph>
      <Form<AssignValues>
        form={form}
        layout="vertical"
        preserve={false}
        initialValues={{ vehicle_type: vehicleType ?? "motor", start: "now", valid_from: null }}
        onValuesChange={(c: Partial<AssignValues>) => c.vehicle_type && form.setFieldValue("plan_code", undefined)}
      >
        <Form.Item name="vehicle_type" label="Jenis kendaraan">
          <Radio.Group
            optionType="button"
            options={VEHICLE_TYPES.map((t) => ({ value: t, label: VEHICLE_LABEL[t] }))}
          />
        </Form.Item>
        <Form.Item
          name="plan_code"
          label="Tarif"
          rules={[{ required: true, message: "Pilih tarif" }]}
          extra={
            options.length === 0 ? (
              <span>
                Belum ada tarif untuk {VEHICLE_LABEL[vt as VehicleType]}. <Link href="/tarif/baru">Buat tarif</Link>
              </span>
            ) : undefined
          }
        >
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="Pilih tarif"
            options={options}
            optionRender={(o) => (
              <div>
                {o.label}
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12 }}>
                  {tariffSummary(o.data.plan)}
                </Typography.Text>
              </div>
            )}
          />
        </Form.Item>
        <Form.Item name="start" label="Mulai berlaku">
          <Radio.Group
            options={[
              { value: "now", label: "Sekarang" },
              { value: "schedule", label: "Jadwalkan" },
            ]}
          />
        </Form.Item>
        {start === "schedule" && (
          <Form.Item
            name="valid_from"
            rules={[
              { required: true, message: "Pilih waktu" },
              {
                validator: (_, v: Dayjs | null) =>
                  !v || v.isAfter(dayjs()) ? Promise.resolve() : Promise.reject(new Error("Tidak boleh di masa lalu")),
              },
            ]}
          >
            <DatePicker
              showTime={{ format: "HH:mm", minuteStep: 5 }}
              format="D MMM YYYY HH:mm"
              disabledDate={(d) => d.isBefore(dayjs().startOf("day"))}
              style={{ width: "100%" }}
            />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}

type QuoteValues = { vehicle_type: VehicleType; range: [Dayjs, Dayjs] };

/** Simulasi biaya satu sesi lewat `POST /v1/admin/tariffs/quote` (perhitungan resmi server). */
function QuoteCard({ locationId, assignments }: { locationId: string; assignments: TariffAssignment[] }) {
  const [form] = Form.useForm<QuoteValues>();
  const quote = useQuote();
  const err = quote.error instanceof ApiError ? quote.error : null;

  // Petunjuk jika waktu masuk sebelum tarif pertama untuk kendaraan itu ditetapkan.
  const hint = (() => {
    if (err?.code !== "tariff_not_configured") return null;
    const v = form.getFieldsValue();
    const first = assignments
      .filter((a) => a.vehicle_type === v.vehicle_type)
      .map((a) => dayjs(a.valid_from))
      .sort((a, b) => a.valueOf() - b.valueOf())[0];
    if (!first) return `Tetapkan tarif ${VEHICLE_LABEL[v.vehicle_type]} untuk lokasi ini dulu.`;
    if (v.range?.[0]?.isBefore(first))
      return `Tarif ${VEHICLE_LABEL[v.vehicle_type]} di lokasi ini baru berlaku ${dt(first.toISOString())}; geser waktu masuk setelahnya.`;
    return null;
  })();

  return (
    <Card size="small" title="Simulasi biaya" extra={<CalculatorOutlined />}>
      <Form<QuoteValues>
        form={form}
        layout="vertical"
        initialValues={{ vehicle_type: "motor", range: [dayjs().subtract(2, "hour").second(0), dayjs().second(0)] }}
        onFinish={(v) =>
          quote.mutate({
            location_id: locationId,
            vehicle_type: v.vehicle_type,
            entered_at: v.range[0].toISOString(),
            exited_at: v.range[1].toISOString(),
          })
        }
        onValuesChange={() => quote.reset()}
      >
        <Form.Item name="vehicle_type" style={{ marginBottom: 12 }}>
          <Radio.Group
            optionType="button"
            options={VEHICLE_TYPES.map((t) => ({ value: t, label: VEHICLE_LABEL[t] }))}
          />
        </Form.Item>
        <Form.Item name="range" label="Masuk – keluar" rules={[{ required: true, message: "Isi waktu masuk dan keluar" }]}>
          <DatePicker.RangePicker showTime={{ format: "HH:mm" }} format="D MMM HH:mm" style={{ width: "100%" }} />
        </Form.Item>
        <Button htmlType="submit" type="primary" ghost block loading={quote.isPending}>
          Hitung
        </Button>
      </Form>

      {err && (
        <Alert type="warning" showIcon style={{ marginTop: 12 }} message={err.message} description={hint ?? undefined} />
      )}
      {quote.data && (
        <div style={{ marginTop: 16 }}>
          <Statistic title="Biaya" value={rupiah(quote.data.quote?.amount ?? 0)} />
          <Descriptions
            size="small"
            column={1}
            style={{ marginTop: 8 }}
            items={[
              {
                key: "plan",
                label: "Tarif dipakai",
                children: (
                  <span>
                    <span className="mono">{quote.data.plan?.code}</span> v{quote.data.plan?.version}
                  </span>
                ),
              },
              { key: "dur", label: "Durasi", children: durationLabel(quote.data.quote?.duration_minutes) },
              ...(quote.data.quote?.billable_hours
                ? [{ key: "h", label: "Jam ditagih", children: `${quote.data.quote.billable_hours} jam` }]
                : []),
              {
                key: "note",
                label: "Catatan",
                children:
                  [
                    quote.data.quote?.grace_applied && "masuk toleransi (gratis)",
                    quote.data.quote?.capped && "kena batas harian",
                  ]
                    .filter(Boolean)
                    .join(", ") || "—",
              },
            ]}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Memakai tarif yang berlaku saat masuk. Belum memperhitungkan periode lintas area dari lokasi lain.
          </Typography.Text>
        </div>
      )}
    </Card>
  );
}
