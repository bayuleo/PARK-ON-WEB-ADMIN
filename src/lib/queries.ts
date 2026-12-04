"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap, type Schemas } from "@/api/client";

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
