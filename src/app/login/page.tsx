"use client";

import { LockOutlined, UserOutlined } from "@ant-design/icons";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input, Select, Typography } from "antd";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ApiError, toApiError } from "@/api/client";
import { Brand } from "@/components/Brand";

type LoginForm = { identifier: string; password: string; tenant_slug?: string };

/** Pesan 409 berisi daftar slug: "pilih tenant_slug: kab-malang, kota-batu". */
function parseTenantSlugs(message: string): string[] {
  const idx = message.indexOf(":");
  if (idx < 0) return [];
  return message
    .slice(idx + 1)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Hanya izinkan redirect ke path internal. */
function safeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/";
  return next;
}

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [form] = Form.useForm<LoginForm>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [tenantSlugs, setTenantSlugs] = useState<string[] | null>(null);

  async function onFinish(values: LoginForm) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const err = toApiError(res.status, body);
        if (err.code === "tenant_required") {
          setTenantSlugs(parseTenantSlugs(err.message));
          setError(null);
          return;
        }
        setError(err);
        if (err.code === "invalid_credentials") form.setFieldValue("password", "");
        return;
      }
      qc.clear();
      router.replace(safeNext(params.get("next")));
      router.refresh();
    } catch {
      setError(new ApiError(0, "network_error", "Tidak bisa terhubung. Periksa jaringan."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 16,
        background: "linear-gradient(160deg, #0d2b22 0%, #0b6e4f 100%)",
      }}
    >
      <Card style={{ width: "100%", maxWidth: 400 }} styles={{ body: { padding: 32 } }}>
        <div style={{ marginBottom: 24 }}>
          <Brand dark={false} />
          <Typography.Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>
            Masuk ke web admin dengan email atau nomor HP.
          </Typography.Paragraph>
        </div>

        {error && (
          <Alert
            type={error.code === "account_locked" ? "warning" : "error"}
            showIcon
            message={error.message}
            style={{ marginBottom: 16 }}
          />
        )}
        {tenantSlugs && (
          <Alert
            type="info"
            showIcon
            message="Akun ini terdaftar di beberapa tenant. Pilih tenant lalu masuk lagi."
            style={{ marginBottom: 16 }}
          />
        )}

        <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false} disabled={loading}>
          <Form.Item
            name="identifier"
            label="Email atau nomor HP"
            rules={[{ required: true, message: "Wajib diisi" }]}
          >
            <Input
              prefix={<UserOutlined />}
              autoComplete="username"
              autoFocus
              placeholder="nama@instansi.go.id / 0812…"
            />
          </Form.Item>
          <Form.Item name="password" label="Password" rules={[{ required: true, message: "Wajib diisi" }]}>
            <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
          </Form.Item>
          {tenantSlugs && (
            <Form.Item name="tenant_slug" label="Tenant" rules={[{ required: true, message: "Pilih tenant" }]}>
              {tenantSlugs.length > 0 ? (
                <Select options={tenantSlugs.map((s) => ({ value: s, label: s }))} placeholder="Pilih tenant" />
              ) : (
                <Input placeholder="mis. kab-malang" />
              )}
            </Form.Item>
          )}
          <Button type="primary" htmlType="submit" block size="large" loading={loading}>
            Masuk
          </Button>
        </Form>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}
