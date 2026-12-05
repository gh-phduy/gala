export const admin_gala_event = {
  lookupPhone: (slug: string) => `/admin/gala-events/${slug}/lookup-phone`,
  confirmCheckIn: (slug: string) =>
    `/admin/gala-events/${slug}/confirm-check-in`,
  undoCheckIn: (slug: string) => `/admin/gala-events/${slug}/undo-check-in`,
  changeSeat: (slug: string) => `/admin/gala-events/${slug}/change-seat`,
  clearTable: (slug: string) => `/admin/gala-events/${slug}/tables/clear`,
  releaseSeat: (slug: string) => `/admin/gala-events/${slug}/release-seat`,
  invitationEnabled: (slug: string) =>
    `/admin/gala-events/${slug}/invitation-enabled`,
  stalls: (slug: string) => `/admin/gala-events/${slug}/stalls`,
  changeStall: (slug: string) => `/admin/gala-events/${slug}/stalls/change`,
  registerStall: (slug: string) => `/admin/gala-events/${slug}/stalls/register`,
  updateStall: (slug: string) => `/admin/gala-events/${slug}/stalls/update`,
  releaseStall: (slug: string) => `/admin/gala-events/${slug}/stalls/release`,
  memberSearch: (slug: string) => `/admin/gala-events/${slug}/member-search`,
  assignMember: (slug: string) => `/admin/gala-events/${slug}/assign-member`,
  seatSyncPreview: (slug: string) =>
    `/admin/gala-events/${slug}/seat-sync/preview`,
  seatSyncApply: (slug: string) => `/admin/gala-events/${slug}/seat-sync/apply`,
  tableReps: (slug: string) => `/admin/gala-events/${slug}/table-reps`,
  readLetter: (slug: string) => `/admin/gala-events/${slug}/letters/read`,
  createGuest: (slug: string) => `/admin/gala-events/${slug}/guests/create`,
  updateGuestInfo: (slug: string) =>
    `/admin/gala-events/${slug}/guests/update-info`,
  actaPhones: (slug: string) => `/admin/gala-events/${slug}/guests/acta-phones`,
  guests: (slug: string) => `/admin/gala-events/${slug}/guests`,
  guest: (slug: string, seatId: string) =>
    `/admin/gala-events/${slug}/guests/${seatId}`,
  publicLayout: (slug: string) => `/gala-events/${slug}/layout`,
};
