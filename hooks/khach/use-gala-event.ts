'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { APIError, GALA_DEFAULT_SLUG, galaEventApi } from '@/lib/khach/api';
import {
  readGalaGuestTickets,
  removeGalaGuestTicket,
  saveGalaGuestTicket,
} from '@/lib/khach/gala-guest-tickets';
import { useMemberSession } from '@/lib/khach/member-session';
import type {
  BookGalaGuestSeatPayload,
  ConfirmGalaSeatPayload,
  GalaInvitationView,
  RegisterGalaStallPayload,
} from '@/types/gala-event.type';

export const galaEventKeys = {
  all: ['gala-event'] as const,
  layout: (slug: string = GALA_DEFAULT_SLUG) =>
    [...galaEventKeys.all, 'layout', slug] as const,
  myInvitation: (slug: string = GALA_DEFAULT_SLUG) =>
    [...galaEventKeys.all, 'my-invitation', slug] as const,
  guestInvitations: (slug: string = GALA_DEFAULT_SLUG) =>
    [...galaEventKeys.all, 'guest-invitations', slug] as const,
  publicInvitation: (slug: string, invitationSlug: string) =>
    [...galaEventKeys.all, 'invitation', slug, invitationSlug] as const,
};

/** Phiên hội viên. `ready` là false khi chưa đọc xong bộ nhớ máy. */
function useGalaAuth(): { token: string | null; ready: boolean } {
  const { token, ready } = useMemberSession();
  return { token, ready };
}

/** Đổi người đăng nhập thì đổi khóa, nhưng không đưa cả token vào khóa. */
function tokenFingerprint(token: string | null): string | null {
  return token ? token.slice(-12) : null;
}

export function useGalaEventLayout(slug: string = GALA_DEFAULT_SLUG) {
  const { token, ready } = useGalaAuth();
  return useQuery({
    // Đăng nhập hoặc đăng xuất thì tải lại để thấy đúng ghế của người đang xem.
    queryKey: [...galaEventKeys.layout(slug), tokenFingerprint(token)],
    queryFn: () => galaEventApi.getLayout(slug),
    // Chờ biết phiên, để người đã đăng nhập không thấy trang của khách lạ trước.
    enabled: ready,
    staleTime: 10_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
}

export function useConfirmGalaSeat(slug: string = GALA_DEFAULT_SLUG) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ConfirmGalaSeatPayload) =>
      galaEventApi.confirmSeat(payload, slug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: galaEventKeys.layout(slug) });
      queryClient.invalidateQueries({
        queryKey: galaEventKeys.myInvitation(slug),
      });
    },
  });
}

/** Thiệp khách ngoài ACTA đã giữ trên máy này, mới nhất đứng trước. */
export function useGalaGuestInvitations(slug: string = GALA_DEFAULT_SLUG) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: galaEventKeys.guestInvitations(slug),
    queryFn: async () => {
      const loaded = await Promise.all(
        readGalaGuestTickets().map(
          async ({ slug: ticketSlug, phoneNumber }) => {
            try {
              const invitation = await galaEventApi.getPublicInvitation(
                ticketSlug,
                slug,
              );
              return { ...invitation, phoneNumber };
            } catch (error: unknown) {
              // Thiệp không còn (Ban tổ chức đã hủy chỗ): bỏ qua thiệp này.
              if (error instanceof APIError && error.statusCode === 404) {
                return null;
              }
              throw error;
            }
          },
        ),
      );
      return loaded.filter(
        (invitation): invitation is NonNullable<typeof invitation> =>
          Boolean(invitation?.seat),
      );
    },
    staleTime: 30_000,
    // Ban tổ chức có thể đổi hoặc xóa chỗ khi khách đang mở trang.
    refetchInterval: 60_000,
  });

  const forget = (invitationSlug: string) => {
    removeGalaGuestTicket(invitationSlug);
    queryClient.setQueryData<GalaInvitationView[]>(
      galaEventKeys.guestInvitations(slug),
      (prev) => prev?.filter((item) => item.slug !== invitationSlug),
    );
  };

  return { invitations: query.data, forget };
}

export function useBookGalaGuestSeat(slug: string = GALA_DEFAULT_SLUG) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: BookGalaGuestSeatPayload) =>
      galaEventApi.bookGuestSeat(payload, slug),
    onSuccess: (invitation) => {
      saveGalaGuestTicket({
        slug: invitation.slug,
        phoneNumber: invitation.phoneNumber ?? '',
      });
      queryClient.setQueryData<GalaInvitationView[]>(
        galaEventKeys.guestInvitations(slug),
        (prev = []) => [
          invitation,
          ...prev.filter((item) => item.slug !== invitation.slug),
        ],
      );
      queryClient.invalidateQueries({ queryKey: galaEventKeys.layout(slug) });
    },
    // Ghế vừa bị giữ mất: làm mới sơ đồ để khách thấy ghế còn trống.
    onError: () => {
      queryClient.invalidateQueries({ queryKey: galaEventKeys.layout(slug) });
    },
  });
}

export function useRegisterGalaStall(slug: string = GALA_DEFAULT_SLUG) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: RegisterGalaStallPayload) =>
      galaEventApi.registerStall(payload, slug),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: galaEventKeys.layout(slug) });
    },
  });
}
