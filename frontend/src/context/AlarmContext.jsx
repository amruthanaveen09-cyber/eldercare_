import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { scheduleService } from '../services/careService';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { unlockAudioContext, playAlarmSound } from '../utils/alarmAudio';

const AlarmContext = createContext(null);

const ACK_KEY = 'eldercare_alarm_acks';
const SNOOZE_KEY = 'eldercare_alarm_snoozes';
const PRE_ALERT_KEY = 'eldercare_alarm_prealerts';

function loadJson(key, fallback = {}) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function AlarmProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const toast = useToast();

  const [audioUnlocked, setAudioUnlocked] = useState(
    () => localStorage.getItem('eldercare_audio_unlocked') === 'true'
  );
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [activeAlarm, setActiveAlarm] = useState(null); // { title, time, isEscalation, doses: [] }
  const [ackMap, setAckMap] = useState(() => loadJson(ACK_KEY));
  const [snoozeMap, setSnoozeMap] = useState(() => loadJson(SNOOZE_KEY));
  const preAlertedRef = useRef(loadJson(PRE_ALERT_KEY));
  const soundIntervalRef = useRef(null);

  const alarmSettings = user?.alarm_settings || {
    enabled: true,
    sound: 'gentle_chime',
    volume: 0.8,
    pre_alert_min: 10,
    escalation_min: 30,
    snooze_min: 5,
  };

  const enableAudio = useCallback(async () => {
    const ok = await unlockAudioContext();
    setAudioUnlocked(true);
    localStorage.setItem('eldercare_audio_unlocked', 'true');
    if (ok) {
      playAlarmSound(alarmSettings.sound, alarmSettings.volume, true);
      toast.success('Alarm sounds enabled for this session.');
    }
  }, [alarmSettings.sound, alarmSettings.volume, toast]);

  const stopSoundLoop = useCallback(() => {
    if (soundIntervalRef.current) {
      clearInterval(soundIntervalRef.current);
      soundIntervalRef.current = null;
    }
  }, []);

  // Repeat sound while alarm modal is open
  useEffect(() => {
    stopSoundLoop();
    if (activeAlarm && alarmSettings.enabled && audioUnlocked) {
      playAlarmSound(alarmSettings.sound, alarmSettings.volume, false);
      soundIntervalRef.current = setInterval(() => {
        playAlarmSound(alarmSettings.sound, alarmSettings.volume, false);
      }, 4500);
    }
    return stopSoundLoop;
  }, [activeAlarm, alarmSettings.enabled, alarmSettings.sound, alarmSettings.volume, audioUnlocked, stopSoundLoop]);

  const checkDueDoses = useCallback(async () => {
    if (!isAuthenticated || !alarmSettings.enabled) return;
    try {
      const windowMin = Math.max(alarmSettings.pre_alert_min || 10, 10);
      const data = await scheduleService.due(windowMin);
      const dueList = data.due || [];
      const nowMs = Date.now();
      const escalationMin = alarmSettings.escalation_min || 30;

      const preAlertDoses = [];
      const triggerDueDoses = [];
      const triggerEscalationDoses = [];

      for (const s of dueList) {
        const baseKey = `${s.medication_id}_${s.scheduled_date}_${s.scheduled_time}`;
        const snoozeUntil = snoozeMap[baseKey];
        if (snoozeUntil && nowMs < snoozeUntil) continue;

        const mins = s.minutes_until_due;
        if (mins > 0 && mins <= (alarmSettings.pre_alert_min || 10)) {
          if (!preAlertedRef.current[baseKey]) {
            preAlertedRef.current[baseKey] = true;
            preAlertDoses.push(s);
          }
        } else if (mins <= 0 && mins > -escalationMin) {
          if (!ackMap[baseKey]) {
            triggerDueDoses.push(s);
          }
        } else if (mins <= -escalationMin) {
          const escKey = `${baseKey}_esc`;
          if (!ackMap[escKey]) {
            triggerEscalationDoses.push(s);
          }
        }
      }

      if (preAlertDoses.length > 0) {
        localStorage.setItem(PRE_ALERT_KEY, JSON.stringify(preAlertedRef.current));
        const first = preAlertDoses[0];
        toast.info(
          `Upcoming dose: ${preAlertDoses.length} dose(s) due soon (${first.scheduled_time}).`,
          6000
        );
        if (audioUnlocked) {
          playAlarmSound(alarmSettings.sound, alarmSettings.volume, true);
        }
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification('ElderCare — Upcoming Dose', {
            body: `${preAlertDoses.length} dose(s) due in ${alarmSettings.pre_alert_min} minutes or less.`,
          });
        }
      }

      if (triggerDueDoses.length > 0 || triggerEscalationDoses.length > 0) {
        const allTrigger = [...triggerEscalationDoses, ...triggerDueDoses];
        const isEsc = triggerEscalationDoses.length > 0;
        setActiveAlarm({
          time: allTrigger[0].scheduled_time,
          isEscalation: isEsc,
          doses: allTrigger,
        });
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification(isEsc ? 'ElderCare — Overdue Dose Alarm!' : 'ElderCare — Medication Due Now', {
            body: `${allTrigger.length} medication dose(s) require attention.`,
          });
        }
      } else {
        setActiveAlarm((prev) => {
          if (!prev) return null;
          const remaining = prev.doses.filter((d) =>
            dueList.some((x) => x.slot_key === d.slot_key)
          );
          return remaining.length > 0 ? { ...prev, doses: remaining } : null;
        });
      }
    } catch {
      // Quietly ignore polling errors
    }
  }, [isAuthenticated, alarmSettings, ackMap, snoozeMap, audioUnlocked, toast]);

  useEffect(() => {
    if (!isAuthenticated) {
      setActiveAlarm(null);
      return;
    }
    checkDueDoses();
    const timer = setInterval(checkDueDoses, 30000);
    return () => clearInterval(timer);
  }, [isAuthenticated, checkDueDoses]);

  const acknowledgeAlarm = () => {
    if (!activeAlarm) return;
    const nextAck = { ...ackMap };
    for (const d of activeAlarm.doses) {
      const baseKey = `${d.medication_id}_${d.scheduled_date}_${d.scheduled_time}`;
      nextAck[baseKey] = true;
      if (activeAlarm.isEscalation || d.minutes_until_due <= -(alarmSettings.escalation_min || 30)) {
        nextAck[`${baseKey}_esc`] = true;
      }
    }
    setAckMap(nextAck);
    localStorage.setItem(ACK_KEY, JSON.stringify(nextAck));
    setActiveAlarm(null);
    stopSoundLoop();
  };

  const snoozeAlarm = (minutes = 5) => {
    if (!activeAlarm) return;
    const until = Date.now() + minutes * 60 * 1000;
    const nextSnooze = { ...snoozeMap };
    for (const d of activeAlarm.doses) {
      const baseKey = `${d.medication_id}_${d.scheduled_date}_${d.scheduled_time}`;
      nextSnooze[baseKey] = until;
    }
    setSnoozeMap(nextSnooze);
    localStorage.setItem(SNOOZE_KEY, JSON.stringify(nextSnooze));
    setActiveAlarm(null);
    stopSoundLoop();
    toast.info(`Alarm snoozed for ${minutes} minutes.`);
  };

  const triggerTestAlarm = () => {
    if (audioUnlocked) {
      playAlarmSound(alarmSettings.sound, alarmSettings.volume, false);
    } else {
      enableAudio();
    }
    toast.info('Playing test alarm sound.');
  };

  return (
    <AlarmContext.Provider
      value={{
        audioUnlocked,
        bannerDismissed,
        setBannerDismissed,
        enableAudio,
        alarmEnabled: !!alarmSettings.enabled,
        activeAlarm,
        acknowledgeAlarm,
        snoozeAlarm,
        triggerTestAlarm,
        refreshDueCheck: checkDueDoses,
        alarmSettings,
      }}
    >
      {children}
    </AlarmContext.Provider>
  );
}

export function useMedicationAlarms() {
  const ctx = useContext(AlarmContext);
  if (!ctx) throw new Error('useMedicationAlarms must be used within AlarmProvider');
  return ctx;
}
