import axiosClient from '../axios';

export type OnboardingGateStatus = 'not_started' | 'pending' | 'cleared' | 'not_cleared';
export type OnboardingModuleState = 'cleared' | 'missing' | 'awaiting_review' | 'unavailable' | 'completed_after_start';

export interface OnboardingScreeningGate {
  id: string;
  label: string;
  status: OnboardingGateStatus;
  clearedOn: string | null;
  reference: string | null;
  note: string | null;
  updatedAt: string | null;
}

export interface OnboardingCdsModule {
  id: string;
  label: string;
  state: OnboardingModuleState;
  completedOn: string | null;
  trainingId: string | null;
}

export interface OnboardingGates {
  cleared: boolean;
  revision: number;
  today: string;
  screenings: OnboardingScreeningGate[];
  modules: OnboardingCdsModule[];
}

export interface OnboardingGateUpdate {
  status: OnboardingGateStatus;
  clearedOn: string | null;
  reference: string | null;
  note: string | null;
  expectedRevision: number;
}

const path = (employeeId: string) => `/employees/${encodeURIComponent(employeeId)}/onboarding-gates`;

/** Endpoint: GET /employees/:employeeId/onboarding-gates */
export async function getOnboardingGates(employeeId: string, agencyId?: string, signal?: AbortSignal): Promise<OnboardingGates> {
  const response = await axiosClient.get<{ success: boolean; gates: OnboardingGates }>(path(employeeId), {
    params: agencyId ? { agencyId } : undefined,
    signal,
  });
  return response.data.gates;
}

/** Endpoint: PUT /employees/:employeeId/onboarding-gates/:gateId */
export async function saveOnboardingGate(employeeId: string, gateId: string, update: OnboardingGateUpdate, agencyId?: string): Promise<OnboardingGates> {
  const response = await axiosClient.put<{ success: boolean; gates: OnboardingGates }>(`${path(employeeId)}/${encodeURIComponent(gateId)}`, update, {
    params: agencyId ? { agencyId } : undefined,
  });
  return response.data.gates;
}

/** The server's message for a failed request, if it sent one. */
export function onboardingGateErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { error?: unknown } } })?.response?.data?.error;
  return typeof message === 'string' && message.trim() ? message : fallback;
}
