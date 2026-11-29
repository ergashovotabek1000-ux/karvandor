/**
 * KARVANDOR — Frontend API Client
 * Mini App da ishlatiladi (3 ta ham)
 *
 * Telegram WebApp -> Auth -> Backend API
 */

const BASE_URL = import.meta?.env?.VITE_API_URL || window.KARVANDOR_API_URL || 'http://localhost:3000';

class KarvandorAPI {
  constructor() {
    this.token = localStorage.getItem('kv_token') || null;
    this.user  = JSON.parse(localStorage.getItem('kv_user') || 'null');
  }

  // ── Telegram WebApp auth ────────────────────
  async init(botType = 'admin') {
    // Telegram WebApp object
    const tg = window.Telegram?.WebApp;
    if (!tg) {
      console.warn('Telegram WebApp topilmadi — demo rejimida ishlamoqda');
      return this._demoLogin(botType);
    }

    tg.ready();
    tg.expand(); // To'liq ekran

    const initData = tg.initData;
    if (!initData) {
      return this._demoLogin(botType);
    }

    try {
      const res = await this._post('/api/auth/telegram', { initData, botType });
      this.token = res.token;
      this.user  = res.user;
      localStorage.setItem('kv_token', res.token);
      localStorage.setItem('kv_user', JSON.stringify(res.user));
      return res.user;
    } catch (err) {
      console.error('Auth failed:', err);
      throw err;
    }
  }

  // Demo login (development uchun)
  async _demoLogin(botType) {
    const demoUsers = {
      admin:  { id: 'demo', role: 'dispatcher', full_name: 'Demo Dispatcher', company_id: 'comp_1' },
      driver: { id: 'demo', role: 'driver',     full_name: 'Demo Haydovchi' },
      cargo:  { id: 'demo', role: 'director',   full_name: 'Demo Rahbar', company_id: 'comp_1' },
    };
    this.user = demoUsers[botType] || demoUsers.admin;
    this.token = 'demo_token';
    return this.user;
  }

  // ── Haydovchilar ────────────────────────────
  async getDrivers()          { return this._get('/api/drivers'); }
  async getPendingDrivers()   { return this._get('/api/drivers/pending'); }
  async getDriver(id)         { return this._get(`/api/drivers/${id}`); }
  async approveDriver(id)     { return this._patch(`/api/drivers/${id}/approve`); }
  async rejectDriver(id, reason) { return this._patch(`/api/drivers/${id}/reject`, { reason }); }
  async updateDriverStatus(id, status) { return this._patch(`/api/drivers/${id}/status`, { status }); }

  // ── Buyurtmalar ─────────────────────────────
  async getOrders(params = {})    { return this._get('/api/orders', params); }
  async getOrder(id)              { return this._get(`/api/orders/${id}`); }
  async createOrder(data)         { return this._post('/api/orders', data); }
  async updateOrderStatus(id, data) { return this._patch(`/api/orders/${id}/status`, data); }
  async addContactLog(id, text)   { return this._post(`/api/orders/${id}/contact-log`, { text }); }

  // ── Smart Match ─────────────────────────────
  async startTrip(data)                  { return this._post('/api/smart-match/start-trip', data); }
  async assignReturnLoad(driverId, listingId) {
    return this._post('/api/smart-match/assign', { driverId, listingId });
  }
  async dismissSmartAlert(driverId) {
    return this._post('/api/smart-match/dismiss', { driverId });
  }

  // ── Yuk e'lonlari ───────────────────────────
  async getListings(params = {}) { return this._get('/api/listings', params); }
  async createListing(data)      { return this._post('/api/listings', data); }

  // ── Bildirishnomalar ────────────────────────
  async getNotifications() { return this._get('/api/notifications'); }

  // ── Supabase Realtime — jonli yangilanish ───
  subscribeToNotifications(companyId, callback) {
    // Supabase client (frontend ANON_KEY ishlatadi)
    if (!window.supabaseClient) return;
    const channel = window.supabaseClient
      .channel(`notifications:${companyId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `company_id=eq.${companyId}`,
      }, (payload) => callback(payload.new))
      .subscribe();
    return () => channel.unsubscribe();
  }

  // ── HTTP Helpers ────────────────────────────
  async _get(path, params = {}) {
    const url = new URL(BASE_URL + path);
    Object.entries(params).forEach(([k, v]) => v !== undefined && url.searchParams.set(k, v));
    return this._request('GET', url.toString());
  }
  async _post(path, body)    { return this._request('POST',  BASE_URL + path, body); }
  async _patch(path, body)   { return this._request('PATCH', BASE_URL + path, body); }
  async _delete(path)        { return this._request('DELETE', BASE_URL + path); }

  async _request(method, url, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;

    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  }
}

// Global instance
window.KarvandorAPI = new KarvandorAPI();
export default window.KarvandorAPI;
