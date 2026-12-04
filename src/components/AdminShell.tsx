"use client";

import {
  ApartmentOutlined,
  CalendarOutlined,
  DashboardOutlined,
  DollarOutlined,
  EnvironmentOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MobileOutlined,
  ScheduleOutlined,
  TeamOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { useQueryClient } from "@tanstack/react-query";
import { Avatar, Button, Dropdown, Grid, Layout, Menu, Result, Spin, Typography } from "antd";
import type { MenuProps } from "antd";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Brand } from "@/components/Brand";
import { useMe } from "@/lib/queries";
import { can, ROLE_LABEL, type Permission } from "@/lib/roles";

const { Sider, Header, Content } = Layout;

type Item = { key: string; icon: ReactNode; label: string; perm?: Permission };

const MENU_GROUPS: { key: string; label?: string; items: Item[] }[] = [
  { key: "home", items: [{ key: "/", icon: <DashboardOutlined />, label: "Beranda" }] },
  {
    key: "master",
    label: "Master data",
    items: [
      { key: "/lokasi", icon: <EnvironmentOutlined />, label: "Lokasi", perm: "masterRead" },
      { key: "/grup-area", icon: <ApartmentOutlined />, label: "Grup area", perm: "masterRead" },
      { key: "/tarif", icon: <DollarOutlined />, label: "Tarif", perm: "masterRead" },
    ],
  },
  {
    key: "sdm",
    label: "Petugas",
    items: [
      { key: "/pegawai", icon: <TeamOutlined />, label: "Pegawai", perm: "staffRead" },
      { key: "/penempatan", icon: <ScheduleOutlined />, label: "Penempatan", perm: "staffRead" },
      { key: "/presensi", icon: <CalendarOutlined />, label: "Presensi", perm: "attendanceRead" },
      { key: "/perangkat", icon: <MobileOutlined />, label: "Perangkat HP", perm: "devices" },
    ],
  },
];

/** Menu hanya berisi halaman yang boleh dibuka peran pengguna. */
type MenuItem = NonNullable<MenuProps["items"]>[number];

function buildMenu(roles: string[]): MenuItem[] {
  const toItem = (i: Item): MenuItem => ({ key: i.key, icon: i.icon, label: <Link href={i.key}>{i.label}</Link> });
  return MENU_GROUPS.flatMap((g): MenuItem[] => {
    const items = g.items.filter((i) => !i.perm || can(roles, i.perm));
    if (!items.length) return [];
    return g.label ? [{ key: g.key, type: "group" as const, label: g.label, children: items.map(toItem) }] : items.map(toItem);
  });
}

function selectedKey(pathname: string): string {
  if (pathname === "/") return "/";
  const first = "/" + pathname.split("/")[1];
  return first;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const screens = Grid.useBreakpoint();
  const [collapsed, setCollapsed] = useState(false);
  const me = useMe();
  const menu = useMemo(() => buildMenu(me.data?.roles ?? []), [me.data?.roles]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    qc.clear();
    router.replace("/login");
    router.refresh();
  }

  if (me.isPending) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <Spin size="large" />
      </div>
    );
  }
  if (me.isError) {
    return (
      <Result
        status="error"
        title="Tidak bisa memuat sesi"
        subTitle={me.error.message}
        extra={[
          <Button key="retry" onClick={() => me.refetch()}>
            Coba lagi
          </Button>,
          <Button key="logout" type="primary" onClick={logout}>
            Login ulang
          </Button>,
        ]}
      />
    );
  }

  const roles = me.data.roles ?? [];
  const isMobile = !screens.md;

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <Sider
        theme="dark"
        width={232}
        collapsible
        collapsed={collapsed}
        collapsedWidth={isMobile ? 0 : 72}
        breakpoint="md"
        onCollapse={setCollapsed}
        trigger={null}
        style={{ position: "sticky", top: 0, height: "100vh", overflow: "auto" }}
      >
        <div style={{ padding: 20, height: 72 }}>
          <Brand collapsed={collapsed} />
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey(pathname)]}
          items={menu}
          onClick={() => isMobile && setCollapsed(true)}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 16px",
            borderBottom: "1px solid #e7ebe9",
            position: "sticky",
            top: 0,
            zIndex: 10,
          }}
        >
          <Button
            type="text"
            aria-label={collapsed ? "Buka menu" : "Tutup menu"}
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed(!collapsed)}
          />
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                {
                  key: "roles",
                  type: "group",
                  label: "Peran",
                  children: roles.map((r) => ({ key: r, label: ROLE_LABEL[r] ?? r, disabled: true })),
                },
                { type: "divider" },
                { key: "logout", icon: <LogoutOutlined />, label: "Keluar", danger: true, onClick: logout },
              ],
            }}
          >
            <Button type="text" style={{ height: 40 }}>
              <Avatar size="small" icon={<UserOutlined />} style={{ background: "#0b6e4f" }} />
              <Typography.Text style={{ marginInlineStart: 8 }}>
                {roles.map((r) => ROLE_LABEL[r] ?? r).join(", ") || "Admin"}
              </Typography.Text>
            </Button>
          </Dropdown>
        </Header>
        <Content style={{ padding: isMobile ? 12 : 24 }}>{children}</Content>
      </Layout>
    </Layout>
  );
}
