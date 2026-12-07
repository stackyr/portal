import axios from 'axios';

/**
 * Axios-ready API client for STACKYR Phase 2 Production Backend integration.
 * Set VITE_USE_MOCK_API=false & VITE_API_BASE_URL to connect live to Express + MongoDB + Cloudinary.
 */
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically retry idempotent GET requests once on cold-start timeouts / transient gateway blips
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    const method = String(config?.method || 'get').toLowerCase();
    const status = error?.response?.status;
    const isTransient =
      error?.code === 'ECONNABORTED' ||
      error?.code === 'ERR_NETWORK' ||
      status === 502 ||
      status === 503 ||
      status === 504;

    if (config && method === 'get' && isTransient && !config.__retriedOnce) {
      config.__retriedOnce = true;
      await new Promise((resolve) => setTimeout(resolve, 450));
      return apiClient(config);
    }
    return Promise.reject(error);
  }
);

export const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== 'false';

export const HAS_PUBLIC_CONFIG_API =
  !USE_MOCK_API || Boolean(import.meta.env.VITE_API_BASE_URL);

export function extractApiError(err, fallback = 'Request failed.') {
  if (err?.response?.data?.error) return err.response.data.error;
  if (err?.code === 'ECONNABORTED' || /timeout of \d+ms exceeded/i.test(String(err?.message || ''))) {
    return 'Server took too long to wake up or respond. Please retry once.';
  }
  return err?.message || fallback;
}
