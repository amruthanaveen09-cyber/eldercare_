import api from './api';

export const residentService = {
  async list(params = {}) {
    const { data } = await api.get('/residents', { params });
    return data;
  },
  async get(id) {
    const { data } = await api.get(`/residents/${id}`);
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/residents', payload);
    return data.resident;
  },
  async update(id, payload) {
    const { data } = await api.put(`/residents/${id}`, payload);
    return data.resident;
  },
  async remove(id) {
    const { data } = await api.delete(`/residents/${id}`);
    return data;
  },
  async setArchived(id, is_archived) {
    const { data } = await api.put(`/residents/${id}/archive`, { is_archived });
    return data.resident;
  },
  async reports(id) {
    const { data } = await api.get(`/residents/${id}/reports`);
    return data;
  },
};

export const medicationService = {
  async list(params = {}) {
    const { data } = await api.get('/medications', { params });
    return data.medications;
  },
  async get(id) {
    const { data } = await api.get(`/medications/${id}`);
    return data.medication;
  },
  async create(payload) {
    const { data } = await api.post('/medications', payload);
    return data.medication;
  },
  async update(id, payload) {
    const { data } = await api.put(`/medications/${id}`, payload);
    return data.medication;
  },
  async remove(id) {
    const { data } = await api.delete(`/medications/${id}`);
    return data;
  },
};

export const scheduleService = {
  async today(params = {}) {
    const { data } = await api.get('/schedules/today', { params });
    return data;
  },
  async byDate(params = {}) {
    const { data } = await api.get('/schedules', { params });
    return data;
  },
  async due(windowMin = 15) {
    const { data } = await api.get('/schedules/due', { params: { window: windowMin } });
    return data;
  },
};

export const checklistService = {
  async get(params = {}) {
    const { data } = await api.get('/checklist', { params });
    return data;
  },
  async signoff(date, round) {
    const { data } = await api.post('/checklist/signoff', { date, round });
    return data.signoff;
  },
  async signoffs(date) {
    const { data } = await api.get('/checklist/signoffs', { params: date ? { date } : {} });
    return data.signoffs;
  },
};

export const administrationService = {
  async record(payload) {
    const { data } = await api.post('/administration', payload);
    return data.record;
  },
  async list(params = {}) {
    const { data } = await api.get('/administration', { params });
    return data;
  },
  async get(id) {
    const { data } = await api.get(`/administration/${id}`);
    return data.record;
  },
  async correct(id, payload) {
    const { data } = await api.put(`/administration/${id}/correct`, payload);
    return data.record;
  },
};

export const doctorService = {
  async list(params = {}) {
    const { data } = await api.get('/doctors', { params });
    return data;
  },
  async onDuty() {
    const { data } = await api.get('/doctors/on-duty');
    return data.doctor;
  },
  async create(payload) {
    const { data } = await api.post('/doctors', payload);
    return data.doctor;
  },
  async update(id, payload) {
    const { data } = await api.put(`/doctors/${id}`, payload);
    return data.doctor;
  },
  async remove(id) {
    const { data } = await api.delete(`/doctors/${id}`);
    return data;
  },
};

export const emergencyService = {
  async info() {
    const { data } = await api.get('/emergency/info');
    return data;
  },
  async logCall(payload) {
    const { data } = await api.post('/emergency/logs', payload);
    return data.log;
  },
  async logs() {
    const { data } = await api.get('/emergency/logs');
    return data.logs;
  },
};

export const reportService = {
  async summary(params = {}) {
    const { data } = await api.get('/reports/summary', { params });
    return data;
  },
  async weekly() {
    const { data } = await api.get('/reports/weekly');
    return data;
  },
  async exportCsv(params = {}) {
    const response = await api.get('/reports/export', {
      params,
      responseType: 'blob',
    });
    const disposition = response.headers['content-disposition'] || '';
    const match = disposition.match(/filename="?([^"]+)"?/);
    const filename = match ? match[1] : 'eldercare-records.csv';
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export const notificationService = {
  async list() {
    const { data } = await api.get('/notifications');
    return data;
  },
  async markRead(id) {
    await api.put(`/notifications/${id}/read`);
  },
  async markAllRead() {
    await api.put('/notifications/read-all');
  },
};

export const settingsService = {
  async get() {
    const { data } = await api.get('/settings');
    return data.settings;
  },
  async update(payload) {
    const { data } = await api.put('/settings', payload);
    return data.settings;
  },
};

export const userService = {
  async list() {
    const { data } = await api.get('/users');
    return data.users;
  },
  async update(id, payload) {
    const { data } = await api.put(`/users/${id}`, payload);
    return data.user;
  },
  async setStatus(id, is_active) {
    const { data } = await api.put(`/users/${id}/status`, { is_active });
    return data.user;
  },
  async updateAlarmSettings(payload) {
    const { data } = await api.put('/users/me/alarm-settings', payload);
    return data.alarm_settings;
  },
  async updateProfile(name) {
    const { data } = await api.put('/users/me/profile', { name });
    return data.user;
  },
  async changePassword(current_password, new_password) {
    const { data } = await api.put('/users/me/password', { current_password, new_password });
    return data;
  },
};

export const medicalReportService = {
  async list(params = {}) {
    const { data } = await api.get('/reports/medical', { params });
    return data;
  },
  async get(id) {
    const { data } = await api.get(`/reports/medical/${id}`);
    return data.report;
  },
  async upload(formData, onProgress) {
    const { data } = await api.post('/reports/medical', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      },
    });
    return data.report;
  },
  async update(id, formData, onProgress) {
    const { data } = await api.put(`/reports/medical/${id}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      },
    });
    return data.report;
  },
  async remove(id) {
    const { data } = await api.delete(`/reports/medical/${id}`);
    return data;
  },
  async restore(id) {
    const { data } = await api.put(`/reports/medical/${id}/restore`);
    return data.report;
  },
  async accessLog(id) {
    const { data } = await api.get(`/reports/medical/${id}/access-log`);
    return data.logs || [];
  },
  async fetchFileBlob(reportId, fileId, download = false) {
    const response = await api.get(`/reports/medical/${reportId}/files/${fileId}`, {
      params: download ? { download: 1 } : {},
      responseType: 'blob',
    });
    return response.data;
  },
};
