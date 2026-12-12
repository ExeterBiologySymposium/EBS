import { createContext, useContext, useSyncExternalStore } from 'react';

export const individualRegistrationDeadline = Date.parse('2026-12-12T05:00:00Z');

export function individualRegistrationStatus(now: number) {
  return now < individualRegistrationDeadline ? 'open' : 'closed';
}

type RegistrationStatus = ReturnType<typeof individualRegistrationStatus>;
export const RegistrationStatusContext = createContext<RegistrationStatus | undefined>(undefined);

function subscribe(onChange: () => void) {
  let timer: number | undefined;
  function update() {
    window.clearTimeout(timer);
    const remaining = individualRegistrationDeadline - Date.now();
    if (remaining > 0) timer = window.setTimeout(update, Math.min(remaining, 2_147_483_647));
    onChange();
  }
  update();
  window.addEventListener('pageshow', update);
  document.addEventListener('visibilitychange', update);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener('pageshow', update);
    document.removeEventListener('visibilitychange', update);
  };
}

export function useRegistrationStatus() {
  const override = useContext(RegistrationStatusContext);
  // Prerender the restricted view so cached HTML never contains an application form.
  const status = useSyncExternalStore<RegistrationStatus>(subscribe, () => individualRegistrationStatus(Date.now()), () => 'closed');
  return override ?? status;
}
