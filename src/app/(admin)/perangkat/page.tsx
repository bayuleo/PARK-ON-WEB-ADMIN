"use client";

import {
  CopyOutlined,
  MobileOutlined,
  PlusOutlined,
  PrinterOutlined,
  ReloadOutlined,
  StopOutlined,
} from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Flex,
  Form,
  Input,
  Modal,
  Popconfirm,
  Result,
  Segmented,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import type { TableColumnsType } from "antd";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { useMemo, useState } from "react";
import { ApiError } from "@/api/client";
import { NoAccess } from "@/components/NoAccess";
import { copyText } from "@/lib/clipboard";
import { PageHeader } from "@/components/PageHeader";
import { useCreateDevice, useDevices, useRevokeDevice, type Device } from "@/lib/queries";
import { useCan } from "@/lib/useCan";

dayjs.extend(relativeTime);

const STATUS: Record<NonNullable<Device["status"]>, { label: string; color: string }> = {
  pending: { label: "Menunggu aktivasi", color: "gold" },
  active: { label: "Aktif", color: "green" },
  revoked: { label: "Dicabut", color: "default" },
};

const dt = (s?: string | null) => (s ? dayjs(s).format("D MMM YYYY HH:mm") : "—");

export default function DevicesPage() {
  const can = useCan("devices");
  const { message } = App.useApp();
  const devices = useDevices();
  const revoke = useRevokeDevice();
  const [filter, setFilter] = useState<"current" | "all">("current");
  const [createOpen, setCreateOpen] = useState(false);
  const [created, setCreated] = useState<Device | null>(null);

  const rows = useMemo(
    () => (devices.data ?? []).filter((d) => filter === "all" || d.status !== "revoked"),
    [devices.data, filter],
  );

  if (!can) return <NoAccess what="perangkat HP jukir" />;

  async function doRevoke(d: Device) {
    try {
      await revoke.mutateAsync(d.id!);
      message.success(`${d.label} dicabut. HP itu langsung tidak bisa dipakai login.`);
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : "Gagal mencabut perangkat");
    }
  }

  const columns: TableColumnsType<Device> = [
    {
      title: "Label",
      dataIndex: "label",
      render: (v: string) => (
        <span>
          <MobileOutlined style={{ marginInlineEnd: 8, color: "#8c8c8c" }} />
          {v}
        </span>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 170,
      render: (s: keyof typeof STATUS, d) => {
        const expired = s === "pending" && d.enrollment_expires_at && dayjs(d.enrollment_expires_at).isBefore(dayjs());
        return expired ? (
          <Tooltip title="Kode enrollment sudah kedaluwarsa. Cabut lalu daftarkan ulang.">
            <Tag color="red">Kode kedaluwarsa</Tag>
          </Tooltip>
        ) : (
          <Tag color={STATUS[s].color}>{STATUS[s].label}</Tag>
        );
      },
    },
    {
      title: "Aktivasi",
      key: "enroll",
      width: 200,
      render: (_, d) =>
        d.status === "pending" ? (
          <Typography.Text type="secondary">kode berlaku s.d. {dt(d.enrollment_expires_at)}</Typography.Text>
        ) : (
          dt(d.enrolled_at)
        ),
    },
    {
      title: "Terakhir terlihat",
      dataIndex: "last_seen_at",
      width: 160,
      responsive: ["md"],
      render: (s: string | null) =>
        s ? (
          <Tooltip title={dt(s)}>
            <span>{dayjs(s).fromNow()}</span>
          </Tooltip>
        ) : (
          "—"
        ),
    },
    {
      title: "",
      key: "actions",
      width: 110,
      align: "right",
      render: (_, d) =>
        d.status !== "revoked" && (
          <Popconfirm
            title={`Cabut ${d.label}?`}
            description={
              <div style={{ maxWidth: 280 }}>
                HP ini langsung keluar dan tidak bisa login lagi. Tidak bisa dibatalkan; untuk memakai lagi,
                daftarkan sebagai perangkat baru.
              </div>
            }
            okText="Cabut"
            okButtonProps={{ danger: true, loading: revoke.isPending }}
            cancelText="Batal"
            onConfirm={() => doRevoke(d)}
          >
            <Button size="small" danger icon={<StopOutlined />}>
              Cabut
            </Button>
          </Popconfirm>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Perangkat HP jukir"
        subtitle="Hanya HP yang terdaftar di sini yang bisa dipakai login app jukir."
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
            Daftarkan HP
          </Button>
        }
      />
      <Card styles={{ body: { padding: 0 } }}>
        <Flex gap={8} style={{ padding: 16 }}>
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: "current", label: "Aktif & menunggu" },
              { value: "all", label: "Semua, termasuk dicabut" },
            ]}
          />
          <div style={{ flex: 1 }} />
          <Tooltip title="Muat ulang">
            <Button icon={<ReloadOutlined />} onClick={() => devices.refetch()} loading={devices.isFetching} />
          </Tooltip>
        </Flex>
        {devices.isError ? (
          <Alert type="error" showIcon style={{ margin: 16 }} message={devices.error.message} />
        ) : (
          <Table<Device>
            rowKey="id"
            columns={columns}
            dataSource={rows}
            loading={devices.isPending}
            scroll={{ x: 700 }}
            pagination={{ pageSize: 20, hideOnSinglePage: true }}
            locale={{ emptyText: "Belum ada perangkat terdaftar." }}
          />
        )}
      </Card>

      <CreateDeviceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(d) => {
          setCreateOpen(false);
          setCreated(d);
        }}
      />
      <EnrollmentCodeModal device={created} onClose={() => setCreated(null)} />
    </>
  );
}

function CreateDeviceModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (d: Device) => void;
}) {
  const [form] = Form.useForm<{ label: string }>();
  const create = useCreateDevice();

  async function submit() {
    const v = await form.validateFields().catch(() => null);
    if (!v) return; // error validasi sudah tampil di form
    try {
      onCreated(await create.mutateAsync(v.label.trim()));
    } catch (e) {
      if (e instanceof ApiError) form.setFields([{ name: "label", errors: [e.message] }]);
      else throw e;
    }
  }

  return (
    <Modal
      title="Daftarkan HP jukir"
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText="Buat kode aktivasi"
      confirmLoading={create.isPending}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" preserve={false} requiredMark={false}>
        <Form.Item
          name="label"
          label="Label perangkat"
          rules={[{ required: true, whitespace: true, message: "Label wajib diisi" }, { max: 80 }]}
          extra="Supaya mudah dikenali, mis. nomor inventaris atau lokasi: HP-07 Alun-alun."
        >
          <Input maxLength={80} autoFocus onPressEnter={submit} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

/** Kode enrollment hanya dikirim backend sekali, saat dibuat. Modal ini tidak bisa ditutup tanpa sengaja. */
function EnrollmentCodeModal({ device, onClose }: { device: Device | null; onClose: () => void }) {
  const { message } = App.useApp();
  if (!device) return null;
  const code = device.enrollment_code ?? "";

  function print() {
    const w = window.open("", "_blank", "width=420,height=560");
    if (!w) return;
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Kode aktivasi</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px;text-align:center}
      .c{font:700 34px ui-monospace,Menlo,Consolas,monospace;letter-spacing:4px;border:2px dashed #333;padding:16px;margin:16px 0}
      small{color:#555}</style></head><body>
      <h2>Park-On · Aktivasi app jukir</h2><p>${esc(device!.label ?? "")}</p>
      <div class="c">${esc(code)}</div>
      <p>Berlaku sampai <b>${esc(dt(device!.enrollment_expires_at))}</b>, sekali pakai.</p>
      <small>Buka app jukir di HP ini, pilih Aktivasi, lalu masukkan kode di atas.</small>
      <script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
  }

  return (
    <Modal
      open
      title="Kode aktivasi HP"
      closable={false}
      maskClosable={false}
      keyboard={false}
      footer={[
        <Button key="print" icon={<PrinterOutlined />} onClick={print}>
          Cetak
        </Button>,
        <Button key="done" type="primary" onClick={onClose}>
          Sudah dicatat, tutup
        </Button>,
      ]}
    >
      <Result
        status="success"
        style={{ padding: "8px 0" }}
        title={device.label}
        subTitle={`Berlaku sampai ${dt(device.enrollment_expires_at)}, sekali pakai.`}
        extra={
          <>
            <Typography.Paragraph
              className="mono"
              style={{
                fontSize: 32,
                fontWeight: 700,
                letterSpacing: 4,
                padding: "12px 16px",
                border: "2px dashed #0b6e4f",
                borderRadius: 8,
                display: "inline-block",
                marginBottom: 8,
              }}
            >
              {code}
            </Typography.Paragraph>
            <div>
              <Button
                icon={<CopyOutlined />}
                onClick={async () => {
                  if (await copyText(code)) message.success("Kode disalin");
                  else message.warning("Tidak bisa menyalin otomatis; catat kode secara manual.");
                }}
              >
                Salin kode
              </Button>
            </div>
          </>
        }
      />
      <Alert
        type="warning"
        showIcon
        message="Kode ini hanya tampil sekali"
        description="Masukkan di app jukir pada HP tersebut, atau cetak/salin sekarang. Jika hilang, cabut perangkat ini lalu daftarkan ulang."
      />
    </Modal>
  );
}
