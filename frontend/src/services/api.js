import axios from 'axios';

/**
 * Axios-ready API client for STACKYR Phase 2 Production Backend integration.
 * Set VITE_USE_MOCK_API=false & VITE_API_BASE_URL to connect live to Express + MongoDB + Cloudinary.
 */
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== 'false';

export const HAS_PUBLIC_CONFIG_API =
  !USE_MOCK_API || Boolean(import.meta.env.VITE_API_BASE_URL);

export function extractApiError(err, fallback = 'Request failed.') {
  return err?.response?.data?.error || err?.message || fallback;
}
