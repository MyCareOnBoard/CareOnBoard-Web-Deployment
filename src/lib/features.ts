/**
 * Feature switches read at build time.
 *
 * HHAeXchange EVV is turned off until VITE_HHAX_EVV_ENABLED=true: the Billing page,
 * the agency settings Integrations tab and the shift details EVV notice are hidden.
 * The backend has its own switch (HHAX_EVV_ENABLED); turn both on together.
 */
export const HHAX_EVV_ENABLED = String(import.meta.env.VITE_HHAX_EVV_ENABLED ?? "").trim().toLowerCase() === "true";
