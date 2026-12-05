import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useSession } from '@/lib/session';
import {
  createAdminGalaEventApi,
  GALA_DEFAULT_SLUG,
} from '@/app/api/admin/gala-event-api';
import type {
  AdminGalaGuestsQuery,
  ApplyGalaSeatSyncPayload,
  AssignGalaMemberPayload,
  ChangeGalaSeatPayload,
  ChangeGalaStallPayload,
  ConfirmGalaCheckInPayload,
  ReleaseGalaSeatPayload,
  ReleaseGalaStallPayload,
  SaveGalaTableRepPayload,
  UpdateGalaGuestInfoPayload,
  UndoGalaCheckInPayload,
} from '@/types/admin/gala-check-in.type';

export const galaCheckInKeys = {
  all: ['admin', 'gala-check-in'] as const,
  guests: (slug: string, query: AdminGalaGuestsQuery) =>
    [...galaCheckInKeys.all, 'guests', slug, query] as const,
  floorplan: (slug: string) =>
    [...galaCheckInKeys.all, 'floorplan', slug] as const,
  stalls: (slug: string) => [...galaCheckInKeys.all, 'stalls', slug] as const,
  tableReps: (slug: string) =>
    [...galaCheckInKeys.all, 'table-reps', slug] as const,
};

/** Tách khỏi `galaCheckInKeys.all` để soát vé không làm bản đang xem tải lại. */
const galaSeatSyncKey = (slug: string) =>
  ['admin', 'gala-seat-sync', slug] as const;

function useAdminGalaApi() {
  const { data: session } = useSession();
  return {
    accessToken: session?.accessToken,
    api: createAdminGalaEventApi({
      accessToken: session?.accessToken,
      refreshToken: session?.refreshToken,
      user: session?.user,
    }),
  };
}

export function useAdminGalaGuests(
  query: AdminGalaGuestsQuery,
  slug: string = GALA_DEFAULT_SLUG,
) {
  const { api, accessToken } = useAdminGalaApi();
  return useQuery({
    queryKey: galaCheckInKeys.guests(slug, query),
    queryFn: () => api.listGuests(query, slug),
    enabled: Boolean(accessToken),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
}

export function useAdminGalaFloorplan(slug: string = GALA_DEFAULT_SLUG) {
  const { api, accessToken } = useAdminGalaApi();
  return useQuery({
    queryKey: galaCheckInKeys.floorplan(slug),
    queryFn: () => api.getFloorplanLayout(slug),
    enabled: Boolean(accessToken),
    refetchInterval: 20_000,
  });
}

export function useAdminGalaTableReps(slug: string = GALA_DEFAULT_SLUG) {
  const { api, accessToken } = useAdminGalaApi();
  return useQuery({
    queryKey: galaCheckInKeys.tableReps(slug),
    queryFn: () => api.listTableReps(slug),
    enabled: Boolean(accessToken),
  });
}

export function useSaveGalaTableRep(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SaveGalaTableRepPayload) =>
      api.saveTableRep(payload, slug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useReadGalaLetter(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  return useMutation({
    mutationFn: (letter: File) => api.readLetter(letter, slug),
  });
}

export function useCreateGalaGuest(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (form: FormData) => api.createGuest(form, slug),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useFillGalaActaPhones(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input?: string | { skip: number }) =>
      typeof input === 'string'
        ? api.fillActaPhones(input, slug)
        : api.fillActaPhones(undefined, slug, input?.skip ?? 0),
    onSuccess: (res) => {
      if (res.found > 0) {
        queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
      }
    },
  });
}

export function useUpdateGalaGuestInfo(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateGalaGuestInfoPayload) =>
      api.updateGuestInfo(payload, slug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useAdminGalaStalls(slug: string = GALA_DEFAULT_SLUG) {
  const { api, accessToken } = useAdminGalaApi();
  return useQuery({
    queryKey: galaCheckInKeys.stalls(slug),
    queryFn: () => api.listStalls(slug),
    enabled: Boolean(accessToken),
  });
}

export function useChangeGalaStall(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ChangeGalaStallPayload) =>
      api.changeStall(payload, slug),
    // Cả khi bị từ chối: thường là vì danh sách đang xem đã cũ.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useAdminRegisterGalaStall(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (form: FormData) => api.registerStall(form, slug),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useAdminUpdateGalaStall(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (form: FormData) => api.updateStall(form, slug),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useReleaseGalaStall(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ReleaseGalaStallPayload) =>
      api.releaseStall(payload, slug),
    // Cả khi bị từ chối: thường là vì danh sách đang xem đã cũ.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useLookupGalaPhone(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  return useMutation({
    mutationFn: (phoneNumber: string) => api.lookupPhone(phoneNumber, slug),
  });
}

export function useLoadGalaGuest(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  return useMutation({
    mutationFn: (seatId: string) => api.getGuest(seatId, slug),
  });
}

export function useConfirmGalaCheckIn(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ConfirmGalaCheckInPayload) =>
      api.confirmCheckIn(payload, slug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useUndoGalaCheckIn(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UndoGalaCheckInPayload) =>
      api.undoCheckIn(payload, slug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useChangeGalaSeat(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ChangeGalaSeatPayload) =>
      api.changeSeat(payload, slug),
    // Cả khi bị từ chối: thường là vì sơ đồ đang xem đã cũ.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useClearGalaTable(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tableNo: number) => api.clearTable(tableNo, slug),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useReleaseGalaSeat(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ReleaseGalaSeatPayload) =>
      api.releaseSeat(payload, slug),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

export function useSetGalaInvitationEnabled(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => api.setInvitationEnabled(enabled, slug),
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: galaCheckInKeys.floorplan(slug),
      });
    },
  });
}

/** Tìm khi đã gõ đủ 2 ký tự; giữ kết quả cũ trong lúc chờ để danh sách không nháy. */
export function useGalaMemberSearch(
  query: string,
  slug: string = GALA_DEFAULT_SLUG,
) {
  const { api, accessToken } = useAdminGalaApi();
  const term = query.trim();
  return useQuery({
    queryKey: [...galaCheckInKeys.all, 'member-search', slug, term] as const,
    queryFn: () => api.searchMembers(term, slug),
    enabled: Boolean(accessToken) && term.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useAssignGalaMember(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AssignGalaMemberPayload) =>
      api.assignMember(payload, slug),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}

/** Bản xem trước chỉ đổi khi người dùng bấm tải lại, không tự đổi lúc đang đọc. */
export function useGalaSeatSyncPreview(slug: string = GALA_DEFAULT_SLUG) {
  const { api, accessToken } = useAdminGalaApi();
  return useQuery({
    queryKey: galaSeatSyncKey(slug),
    queryFn: () => api.previewSeatSync(slug),
    enabled: Boolean(accessToken),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useApplyGalaSeatSync(slug: string = GALA_DEFAULT_SLUG) {
  const { api } = useAdminGalaApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ApplyGalaSeatSyncPayload) =>
      api.applySeatSync(payload, slug),
    // Cả khi lỗi: hết giờ chờ thì máy chủ vẫn có thể đã ghi xong.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaCheckInKeys.all });
    },
  });
}
