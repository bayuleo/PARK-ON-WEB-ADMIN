"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap, type Schemas } from "@/api/client";
import type { paths } from "@/api/schema";

export type Location = Schemas["Location"];
export type AreaGroup = Schemas["AreaGroup"];
export type Claims = Schemas["Claims"];

export const qk = {
  me: ["me"] as const,
  locations: ["locations"] as const,
  location: (id: string) => ["locations", id] as const,
  areaGroups: ["area-groups"] as const,
};

// --- sesi ---------------------------------------------------------------

export function useMe() {
  return useQuery({
    queryKey: qk.me,
    queryFn: () => unwrap(api.GET("/v1/auth/me")),
    staleTime: 5 * 60_000,
  });
}

// --- grup area -----------------------------------------------------------

export function useAreaGroups() {
  return useQuery({
    queryKey: qk.areaGroups,
    queryFn: async () => (await unwrap(api.GET("/v1/admin/area-groups"))).items ?? [],
  });
}

export function useCreateAreaGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Pick<AreaGroup, "code" | "name">) =>
      unwrap(api.POST("/v1/admin/area-groups", { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.areaGroups }),
  });
}

// --- lokasi --------------------------------------------------------------

export function useLocations() {
  return useQuery({
    queryKey: qk.locations,
    queryFn: async () => (await unwrap(api.GET("/v1/admin/locations"))).items ?? [],
  });
}

export function useLocation(id: string) {
  return useQuery({
    queryKey: qk.location(id),
    queryFn: () =>
      unwrap(api.GET("/v1/admin/locations/{id}", { params: { path: { id } } })),
  });
}

export function useCreateLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Location) => unwrap(api.POST("/v1/admin/locations", { body })),
    onSuccess: (loc) => {
      qc.invalidateQueries({ queryKey: qk.locations });
      if (loc.id) qc.setQueryData(qk.location(loc.id), loc);
    },
  });
}

/** PUT mengganti seluruh isi lokasi: kirim semua field, bukan hanya yang berubah. */
export function useUpdateLocation(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Location) =>
      unwrap(api.PUT("/v1/admin/locations/{id}", { params: { path: { id } }, body })),
    onSuccess: (loc) => {
      qc.setQueryData(qk.location(id), loc);
      qc.invalidateQueries({ queryKey: qk.locations });
    },
  });
}

// --- tarif ---------------------------------------------------------------

export type TariffPlan = Schemas["TariffPlan"];
export type TariffPlanInput = Schemas["TariffPlanInput"];
export type TariffAssignment = Schemas["TariffAssignment"];
export type QuoteInput = NonNullable<
  paths["/v1/admin/tariffs/quote"]["post"]["requestBody"]
>["content"]["application/json"];

export const tariffKeys = {
  all: ["tariffs"] as const,
  versions: (code: string) => ["tariffs", code, "versions"] as const,
  locationAssignments: (id: string) => ["locations", id, "tariffs"] as const,
};

/** Versi terbaru setiap kode tarif. */
export function useTariffs() {
  return useQuery({
    queryKey: tariffKeys.all,
    queryFn: async () => (await unwrap(api.GET("/v1/admin/tariffs"))).items ?? [],
  });
}

/** Semua versi satu tarif, terbaru dulu. */
export function useTariffVersions(code: string) {
  return useQuery({
    queryKey: tariffKeys.versions(code),
    queryFn: async () =>
      (await unwrap(api.GET("/v1/admin/tariffs/{code}/versions", { params: { path: { code } } }))).items ?? [],
  });
}

export function useCreateTariff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: TariffPlanInput) => unwrap(api.POST("/v1/admin/tariffs", { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: tariffKeys.all }),
  });
}

export function useCreateTariffVersion(code: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: TariffPlanInput) =>
      unwrap(api.POST("/v1/admin/tariffs/{code}/versions", { params: { path: { code } }, body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: tariffKeys.all }),
  });
}

export function useLocationTariffs(locationId: string) {
  return useQuery({
    queryKey: tariffKeys.locationAssignments(locationId),
    queryFn: async () =>
      (await unwrap(api.GET("/v1/admin/locations/{id}/tariffs", { params: { path: { id: locationId } } }))).items ??
      [],
  });
}

export function useAssignTariff(locationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { vehicle_type: TariffPlanInput["vehicle_type"]; plan_code: string; valid_from?: string }) =>
      unwrap(api.POST("/v1/admin/locations/{id}/tariffs", { params: { path: { id: locationId } }, body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: tariffKeys.locationAssignments(locationId) }),
  });
}

export function useQuote() {
  return useMutation({
    mutationFn: (body: QuoteInput) => unwrap(api.POST("/v1/admin/tariffs/quote", { body })),
  });
}
