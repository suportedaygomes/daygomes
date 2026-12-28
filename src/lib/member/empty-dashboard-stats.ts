import type { MemberDashboardStats } from "@/lib/member/dashboard-stats";

export function emptyMemberDashboardStats(): MemberDashboardStats {
  return {
    enrollmentCount: 0,
    phasesOpenCount: 0,
    submittedForCorrection: 0,
    finalizedActivitiesCount: 0,
    pendingActionCount: 0,
    enrollments: [],
    notifications: [],
    recentCorrections: [],
  };
}