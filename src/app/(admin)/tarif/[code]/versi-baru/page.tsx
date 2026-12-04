"use client";

import { Alert, App, Result, Skeleton } from "antd";
import { useRouter } from "next/navigation";
import { use } from "react";
import { PageHeader } from "@/components/PageHeader";
import { TariffForm } from "@/components/TariffForm";
import { useCreateTariffVersion, useTariffVersions } from "@/lib/queries";
import { useCan } from "@/lib/useCan";

export default function NewTariffVersionPage({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent(use(params).code);
  const router = useRouter();
  const { message } = App.useApp();
  const versions = useTariffVersions(code);
  const create = useCreateTariffVersion(code);
  const canWrite = useCan("masterWrite");
  const back = `/tarif/${encodeURIComponent(code)}`;

  return (
    <>
      <PageHeader
        title="Versi baru"
        crumbs={[{ title: "Tarif", href: "/tarif" }, { title: code, href: back }, { title: "Versi baru" }]}
      />
      {!canWrite ? (
        <Result status="403" title="Tidak ada akses" subTitle="Hanya Admin Tenant yang bisa mengubah tarif." />
      ) : versions.isPending ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : versions.isError ? (
        <Alert type="error" showIcon message={versions.error.message} />
      ) : (
        <TariffForm
          mode="version"
          base={versions.data[0]}
          submitting={create.isPending}
          onCancel={() => router.push(back)}
          onSubmit={async (input) => {
            const p = await create.mutateAsync(input);
            message.success(`Versi ${p.version} disimpan`);
            await versions.refetch();
            router.replace(back);
          }}
        />
      )}
    </>
  );
}
