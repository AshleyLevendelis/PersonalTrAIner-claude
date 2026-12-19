// Where the Exercise notice of a weekly workout's day given back to the plan is kept (designer-swaps.ts), in its own
// tiny file so Exercise can ask "is there one?" without loading the notice or the swaps on first paint (test:bundle).
export const designerSwapNoticeKey = (profileId: string) => `fitplan_designer_swap_notice_v1:${profileId}`
export const DESIGNER_SWAP_NOTICE_EVENT = 'fitplan-designer-swaps-cleared'
export function hasDesignerSwapNotice(profileId: string | undefined): boolean {
  if (!profileId) return false
  try { return localStorage.getItem(designerSwapNoticeKey(profileId)) != null } catch { return false }
}
