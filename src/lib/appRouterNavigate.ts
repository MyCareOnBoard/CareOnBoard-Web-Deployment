type AppNavigateFn = (to: string) => void;

let registeredNavigate: AppNavigateFn | null = null;

export function registerAppNavigate(navigate: AppNavigateFn | null): void {
  registeredNavigate = navigate;
}

export function hasAppNavigate(): boolean {
  return registeredNavigate !== null;
}

export function navigateWithAppRouter(to: string): boolean {
  if (!registeredNavigate) return false;
  registeredNavigate(to);
  return true;
}
