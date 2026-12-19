import api from './api';

export const authService = {
  async login(email, password) {
    const { data } = await api.post('/auth/login', { email, password });
    return data;
  },
  async logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore logout network errors
    }
  },
  async me() {
    const { data } = await api.get('/auth/me');
    return data.user;
  },
  async register(payload) {
    const { data } = await api.post('/auth/register', payload);
    return data.user;
  },
};
