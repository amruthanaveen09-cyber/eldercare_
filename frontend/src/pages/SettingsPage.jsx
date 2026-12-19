import React, { useState, useEffect, useCallback } from 'react';
import { BellRing, Volume2, UserPlus, Shield, Save } from 'lucide-react';
import {
  Card,
  Badge,
  Button,
  Input,
  Select,
  Modal,
  Loader,
  PageHeader,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useMedicationAlarms } from '../context/AlarmContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { userService, settingsService } from '../services/careService';
import { getApiErrorMessage } from '../services/api';

export default function SettingsPage() {
  const { user, isAdmin, updateUserLocal } = useAuth();
  const { enableAudio, alarmSettings } = useMedicationAlarms();
  const toast = useToast();

  const [profileName, setProfileName] = useState(user?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwForm, setPwForm] = useState({ current: '', next: '' });
  const [savingPw, setSavingPw] = useState(false);

  const [alarmForm, setAlarmForm] = useState({
    enabled: alarmSettings?.enabled ?? true,
    sound: alarmSettings?.sound || 'gentle_chime',
    pre_alert_min: alarmSettings?.pre_alert_min ?? 10,
    snooze_min: alarmSettings?.snooze_min ?? 5,
  });
  const [savingAlarm, setSavingAlarm] = useState(false);

  const [users, setUsers] = useState([]);
  const [homeSettings, setHomeSettings] = useState(null);
  const [loadingAdmin, setLoadingAdmin] = useState(false);

  const [newUserOpen, setNewUserOpen] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'caregiver' });
  const [creatingUser, setCreatingUser] = useState(false);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingAdmin(true);
    try {
      const [uList, sData] = await Promise.all([userService.list(), settingsService.get()]);
      setUsers(uList || []);
      setHomeSettings(sData);
    } catch {
      // Non-fatal
    } finally {
      setLoadingAdmin(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await userService.updateProfile(profileName.trim());
      updateUserLocal({ name: updated.name });
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      await userService.changePassword(pwForm.current, pwForm.next);
      toast.success('Password changed successfully.');
      setPwForm({ current: '', next: '' });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not change password.'));
    } finally {
      setSavingPw(false);
    }
  };

  const handleSaveAlarm = async (e) => {
    e.preventDefault();
    setSavingAlarm(true);
    try {
      const saved = await userService.updateAlarmSettings({
        ...alarmForm,
        pre_alert_min: Number(alarmForm.pre_alert_min),
        snooze_min: Number(alarmForm.snooze_min),
      });
      updateUserLocal({ alarm_settings: saved });
      toast.success('Alarm preferences saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save alarm settings.'));
    } finally {
      setSavingAlarm(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      await authService.register(newUser);
      toast.success('Staff account created.');
      setNewUserOpen(false);
      setNewUser({ name: '', email: '', password: '', role: 'caregiver' });
      await loadAdminData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not create account.'));
    } finally {
      setCreatingUser(false);
    }
  };

  const toggleUserStatus = async (u) => {
    try {
      await userService.setStatus(u.id, !u.is_active);
      toast.success(`${u.name} is now ${!u.is_active ? 'active' : 'disabled'}.`);
      await loadAdminData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not update user status.'));
    }
  };

  const handleSaveHomeSettings = async (e) => {
    e.preventDefault();
    try {
      await settingsService.update(homeSettings);
      toast.success('Facility & emergency settings saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save facility settings.'));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Manage your profile, medication reminder alarms, and staff accounts"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Profile */}
        <Card>
          <h2 className="mb-4 text-lg font-bold text-primary">My Profile</h2>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Input
              label="Full Name"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
            />
            <Input label="Email" value={user?.email || ''} disabled />
            <Button type="submit" variant="primary" loading={savingProfile}>
              <Save className="h-4 w-4" /> Save Name
            </Button>
          </form>
        </Card>

        {/* Password */}
        <Card>
          <h2 className="mb-4 text-lg font-bold text-primary">Change Password</h2>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <Input
              label="Current Password"
              type="password"
              required
              value={pwForm.current}
              onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
            />
            <Input
              label="New Password"
              type="password"
              required
              value={pwForm.next}
              onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
            />
            <Button type="submit" variant="outline" loading={savingPw}>
              Update Password
            </Button>
          </form>
        </Card>
      </div>

      {/* Alarm Preferences */}
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-secondary-dark" />
            <div>
              <h2 className="text-lg font-bold text-primary">Medication Reminder Alarm</h2>
              <p className="text-xs text-ink-muted">
                Configure in-app visual and audio alerts for due doses
              </p>
            </div>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={enableAudio}>
            <Volume2 className="h-4 w-4" /> Test &amp; Enable Alarm Sound
          </Button>
        </div>

        <form onSubmit={handleSaveAlarm} className="grid grid-cols-1 gap-4 sm:grid-cols-4 sm:items-end">
          <Select
            label="Alarms Enabled"
            value={alarmForm.enabled ? 'true' : 'false'}
            onChange={(e) => setAlarmForm({ ...alarmForm, enabled: e.target.value === 'true' })}
          >
            <option value="true">Enabled</option>
            <option value="false">Disabled</option>
          </Select>
          <Select
            label="Alarm Tone"
            value={alarmForm.sound}
            onChange={(e) => setAlarmForm({ ...alarmForm, sound: e.target.value })}
          >
            <option value="gentle_chime">Gentle Chime</option>
            <option value="soft_bell">Soft Bell</option>
            <option value="urgent_beep">Urgent Beep</option>
          </Select>
          <Input
            label="Pre-Alert (minutes)"
            type="number"
            min={0}
            max={60}
            value={alarmForm.pre_alert_min}
            onChange={(e) => setAlarmForm({ ...alarmForm, pre_alert_min: e.target.value })}
          />
          <Button type="submit" variant="primary" loading={savingAlarm}>
            Save Alarm Settings
          </Button>
        </form>
      </Card>

      {/* Admin: Staff Accounts & Facility Settings */}
      {isAdmin && (
        <>
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-bold text-primary">Staff &amp; Caregiver Accounts</h2>
              </div>
              <Button size="sm" variant="primary" onClick={() => setNewUserOpen(true)}>
                <UserPlus className="h-4 w-4" /> Add Staff Account
              </Button>
            </div>

            {loadingAdmin ? (
              <Loader label="Loading staff accounts…" />
            ) : (
              <div className="divide-y divide-border">
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-bold text-primary">{u.name}</p>
                      <p className="text-xs text-ink-muted">{u.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={u.role === 'admin' ? 'primary' : 'secondary'}>
                        {u.role}
                      </Badge>
                      <Badge variant={u.is_active ? 'success' : 'neutral'}>
                        {u.is_active ? 'Active' : 'Disabled'}
                      </Badge>
                      {u.id !== user?.id && (
                        <Button size="sm" variant="outline" onClick={() => toggleUserStatus(u)}>
                          {u.is_active ? 'Disable' : 'Activate'}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {homeSettings && (
            <Card>
              <h2 className="mb-4 text-lg font-bold text-primary">Facility &amp; Emergency Info</h2>
              <form onSubmit={handleSaveHomeSettings} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Old-Age Home Name"
                  value={homeSettings.home_name || ''}
                  onChange={(e) =>
                    setHomeSettings({ ...homeSettings, home_name: e.target.value })
                  }
                />
                <Input
                  label="Tie-Up Hospital Name"
                  value={homeSettings.hospital?.name || ''}
                  onChange={(e) =>
                    setHomeSettings({
                      ...homeSettings,
                      hospital: { ...(homeSettings.hospital || {}), name: e.target.value },
                    })
                  }
                />
                <Input
                  label="Ambulance Number"
                  value={homeSettings.emergency_numbers?.ambulance || ''}
                  onChange={(e) =>
                    setHomeSettings({
                      ...homeSettings,
                      emergency_numbers: {
                        ...(homeSettings.emergency_numbers || {}),
                        ambulance: e.target.value,
                      },
                    })
                  }
                />
                <Input
                  label="Emergency Helpline"
                  value={homeSettings.emergency_numbers?.emergency || ''}
                  onChange={(e) =>
                    setHomeSettings({
                      ...homeSettings,
                      emergency_numbers: {
                        ...(homeSettings.emergency_numbers || {}),
                        emergency: e.target.value,
                      },
                    })
                  }
                />
                <div className="sm:col-span-2">
                  <Button type="submit" variant="primary">
                    Save Facility Settings
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </>
      )}

      {/* Add Staff Modal */}
      <Modal
        open={newUserOpen}
        onClose={() => setNewUserOpen(false)}
        title="Add Staff Account"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <Input
            label="Full Name"
            required
            value={newUser.name}
            onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
          />
          <Input
            label="Email"
            type="email"
            required
            value={newUser.email}
            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
          />
          <Input
            label="Initial Password"
            type="password"
            required
            value={newUser.password}
            onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
          />
          <Select
            label="Role"
            value={newUser.role}
            onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
          >
            <option value="caregiver">Caregiver</option>
            <option value="admin">Administrator</option>
          </Select>
          <div className="flex justify-end gap-2.5">
            <Button variant="outline" onClick={() => setNewUserOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={creatingUser}>
              Create Account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
