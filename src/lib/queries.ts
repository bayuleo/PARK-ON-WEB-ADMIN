"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, toApiError, unwrap, type Schemas } from "@/api/client";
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

// --- pegawai, penempatan, presensi ----------------------------------------

export type Employee = Schemas["Employee"];
export type Placement = Schemas["Placement"];
export type AttendanceRow = Schemas["AttendanceRow"];
export type EmployeeInput = NonNullable<
  paths["/v1/admin/employees"]["post"]["requestBody"]
>["content"]["application/json"];

export const staffKeys = {
  employees: ["employees"] as const,
  placements: (employeeId?: string) => ["placements", employeeId ?? "all"] as const,
  attendance: (date: string) => ["attendance", date] as const,
};

export function useEmployees(enabled = true) {
  return useQuery({
    queryKey: staffKeys.employees,
    queryFn: async () => (await unwrap(api.GET("/v1/admin/employees"))).items ?? [],
    enabled,
  });
}

export function useCreateEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: EmployeeInput) => unwrap(api.POST("/v1/admin/employees", { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: staffKeys.employees }),
  });
}

/** Semua penempatan, atau milik satu pegawai. */
export function usePlacements(employeeId?: string, enabled = true) {
  return useQuery({
    queryKey: staffKeys.placements(employeeId),
    queryFn: async () =>
      (
        await unwrap(
          api.GET("/v1/admin/placements", { params: { query: employeeId ? { employee_id: employeeId } : {} } }),
        )
      ).items ?? [],
    enabled,
  });
}

export function useCreatePlacement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Placement) => unwrap(api.POST("/v1/admin/placements", { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["placements"] }),
  });
}

export function useAttendance(date: string) {
  return useQuery({
    queryKey: staffKeys.attendance(date),
    queryFn: async () =>
      (await unwrap(api.GET("/v1/admin/attendance", { params: { query: { date } } }))).items ?? [],
    refetchInterval: 60_000,
  });
}

// --- perangkat HP jukir --------------------------------------------------

export type Device = Schemas["Device"];

export function useDevices() {
  return useQuery({
    queryKey: ["devices"],
    queryFn: async () => (await unwrap(api.GET("/v1/admin/devices"))).items ?? [],
  });
}

export function useCreateDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (label: string) => unwrap(api.POST("/v1/admin/devices", { body: { label } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["devices"] }),
  });
}

export function useRevokeDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { response, error } = await api.POST("/v1/admin/devices/{id}/revoke", { params: { path: { id } } });
      if (!response.ok) throw toApiError(response.status, error);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["devices"] }),
  });
}
