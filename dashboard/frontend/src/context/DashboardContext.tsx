import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  TelemetryData,
  Device,
  DeviceKind,
  QueryLogEntry,
  DeviceMonitoringStats,
  CustomSplashConfig,
  CustomWebsiteRule,
  OperatorUser,
  TabType,
  AuthResponse,
  SystemConfigItem,
  RuntimeConfig,
  MonitoringStorageStats,
  PurgeResult
} from '../types/index.js';
import { ApiClient } from '../services/apiClient.js';
import { useAudio } from '../hooks/useAudio.js';
import { useToast } from '../components/common/Toast.js';
import { errMsg, safeParse } from '../lib/utils.js';

interface DashboardContextType {
  telemetry: TelemetryData | null;
  devices: Device[];
  selectedDevice: Device | null;
  selectedMonitoring: DeviceMonitoringStats | null;
  queries: QueryLogEntry[];
  blockedServices: string[];
  customWebsites: CustomWebsiteRule[];
  systemConfigs: SystemConfigItem[];
  runtimeConfig: RuntimeConfig | null;
  activeTab: TabType;
  soundEnabled: boolean;
  crtEnabled: boolean;
  qrModalOpen: boolean;
  loading: boolean;
  /** Set when the telemetry link to the backend is failing. */
  error: string | null;

  // Auth State
  isAuthenticated: boolean;
  operator: OperatorUser | null;
  login: (username: string, password: string) => Promise<AuthResponse>;
  logout: () => void;

  // Actions
  setActiveTab: (tab: TabType) => void;
  setSoundEnabled: (val: boolean | ((prev: boolean) => boolean)) => void;
  setCrtEnabled: (val: boolean | ((prev: boolean) => boolean)) => void;
  setQrModalOpen: (val: boolean) => void;
  selectDevice: (id: string) => void;
  toggleKillswitch: () => Promise<void>;
  toggleDeviceBypass: (id: string, bypassed: boolean) => Promise<void>;
  setAllowThreats: (id: string, allowed: boolean) => Promise<void>;
  freezeDevice: (id: string, minutes: number) => Promise<void>;
  addDevice: (name: string, kind: DeviceKind) => Promise<boolean>;
  removeDevice: (id: string) => Promise<boolean>;
  setDeviceCurfew: (id: string, curfew: { enabled: boolean; startHour: number; endHour: number }) => Promise<boolean>;
  toggleUniversalService: (serviceId: string) => Promise<void>;
  addUniversalWebsite: (domain: string) => Promise<void>;
  removeUniversalWebsite: (domain: string) => Promise<void>;
  toggleDeviceService: (deviceId: string, serviceId: string) => Promise<void>;
  updateDeviceRules: (deviceId: string, services: string[], customRules: string[]) => Promise<void>;
  updateDeviceSplash: (deviceId: string, splash: CustomSplashConfig) => Promise<void>;
  saveConfig: (item: Partial<SystemConfigItem>) => Promise<void>;
  deleteConfig: (key: string) => Promise<void>;
  refreshConfigs: () => Promise<void>;
  monitoringStorageStats: MonitoringStorageStats | null;
  refreshMonitoringStats: () => Promise<void>;
  purgeDeviceLogs: (deviceId: string, olderThanDays?: number) => Promise<PurgeResult>;
  purgeGlobalLogs: (options: { deviceId?: string; clientIp?: string; olderThanDays?: number }) => Promise<PurgeResult>;
  refreshAll: () => Promise<void>;
  playBeep: (freq?: number, duration?: number, type?: OscillatorType) => void;
}

const DashboardContext = createContext<DashboardContextType | null>(null);

const POLL_MS = 3500;

const getTabFromHash = (): TabType => {
  if (typeof window === 'undefined') return 'global';
  const hash = window.location.hash.replace('#', '').toLowerCase();
  if (hash === 'devices') return 'devices';
  if (hash === 'splash') return 'splash';
  if (hash === 'configs') return 'configs';
  return 'global';
};

const readFlag = (key: string, fallback: boolean): boolean => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
};

const writeFlag = (key: string, value: boolean): void => {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch {
    /* storage unavailable (private mode) – preference simply isn't persisted */
  }
};

export const DashboardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const toast = useToast();

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => Boolean(ApiClient.getToken()));
  const [operator, setOperator] = useState<OperatorUser | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return safeParse<OperatorUser | null>(localStorage.getItem('cyber_proxy_operator'), null);
    } catch {
      return null;
    }
  });

  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [selectedMonitoring, setSelectedMonitoring] = useState<DeviceMonitoringStats | null>(null);
  const [queries, setQueries] = useState<QueryLogEntry[]>([]);
  const [blockedServices, setBlockedServices] = useState<string[]>([]);
  const [customWebsites, setCustomWebsites] = useState<CustomWebsiteRule[]>([]);
  const [systemConfigs, setSystemConfigs] = useState<SystemConfigItem[]>([]);
  const [runtimeConfig, setRuntimeConfig] = useState<RuntimeConfig | null>(null);
  const [monitoringStorageStats, setMonitoringStorageStats] = useState<MonitoringStorageStats | null>(null);
  const [activeTab, setActiveTabState] = useState<TabType>(getTabFromHash);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => readFlag('cyber_proxy_sound', true));
  const [crtEnabled, setCrtEnabledState] = useState<boolean>(() => readFlag('cyber_proxy_crt', true));
  const [qrModalOpen, setQrModalOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const { playBeep, playAlarm } = useAudio(soundEnabled);

  // Latest requested monitoring device – stops a slow response for device A overwriting device B.
  const monitoringReq = useRef<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedDeviceId;

  const setSoundEnabled = useCallback((val: boolean | ((prev: boolean) => boolean)) => {
    setSoundEnabledState((prev) => {
      const next = typeof val === 'function' ? val(prev) : val;
      writeFlag('cyber_proxy_sound', next);
      return next;
    });
  }, []);

  const setCrtEnabled = useCallback((val: boolean | ((prev: boolean) => boolean)) => {
    setCrtEnabledState((prev) => {
      const next = typeof val === 'function' ? val(prev) : val;
      writeFlag('cyber_proxy_crt', next);
      return next;
    });
  }, []);

  // Sync tab state with browser URL hash
  const setActiveTab = (tab: TabType) => {
    playBeep(850, 0.04);
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      window.location.hash = `#${tab}`;
      window.scrollTo({ top: 0 });
    }
  };

  useEffect(() => {
    const handleHashChange = () => setActiveTabState(getTabFromHash());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Listen for 401 unauthorized
  useEffect(() => {
    const handleUnauthorized = () => {
      setIsAuthenticated(false);
      setOperator(null);
      setTelemetry(null);
      setDevices([]);
      setSelectedDeviceId(null);
      toast.info('Session expired — sign in again.');
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, [toast]);

  const login = async (username: string, password: string): Promise<AuthResponse> => {
    try {
      const res = await ApiClient.login(username, password);
      if (res.success && res.token) {
        setIsAuthenticated(true);
        setOperator(res.user || { username, role: 'operator' });
        // initial data load is triggered by the isAuthenticated effect below
      }
      return res;
    } catch (err) {
      return { success: false, error: errMsg(err, 'Authentication failed') };
    }
  };

  const logout = () => {
    playBeep(450, 0.08);
    ApiClient.clearToken();
    setIsAuthenticated(false);
    setOperator(null);
    setTelemetry(null);
    setDevices([]);
    setSelectedDeviceId(null);
    setSelectedMonitoring(null);
    setQueries([]);
  };

  // ---------- Fetchers (throw on failure so callers can decide how to react) ----------
  const fetchTelemetry = useCallback(async () => {
    const data = await ApiClient.getTelemetry();
    setTelemetry(data);
    if (data.services) setBlockedServices(data.services);
  }, []);

  const fetchQueries = useCallback(async () => {
    setQueries(await ApiClient.getQueries());
  }, []);

  const fetchDevices = useCallback(async () => {
    const list = await ApiClient.getDevices();
    setDevices(list);
    // functional update: no dependency on selectedDeviceId (that used to re-trigger the whole refresh on each click)
    setSelectedDeviceId((cur) => (cur && list.some((d) => d.id === cur) ? cur : list[0]?.id ?? null));
  }, []);

  const fetchServices = useCallback(async () => {
    const res = await ApiClient.getBlockedServices();
    setBlockedServices(res.services);
    setCustomWebsites(res.customWebsites);
  }, []);

  const fetchMonitoring = useCallback(async (devId: string) => {
    monitoringReq.current = devId;
    const data = await ApiClient.getDeviceMonitoring(devId);
    if (monitoringReq.current === devId) setSelectedMonitoring(data);
  }, []);

  const fetchConfigs = useCallback(async () => {
    const res = await ApiClient.getConfigs();
    setSystemConfigs(res.configs || []);
    setRuntimeConfig(res.runtime || null);
  }, []);

  const fetchMonitoringStats = useCallback(async () => {
    setMonitoringStorageStats(await ApiClient.getMonitoringStats());
  }, []);

  // Public refreshers swallow errors (UI shows stale data + the OFFLINE banner instead of crashing)
  const quiet = useCallback(<A extends unknown[]>(fn: (...a: A) => Promise<void>) => {
    return async (...a: A) => {
      try {
        await fn(...a);
      } catch {
        /* handled by caller-level error reporting */
      }
    };
  }, []);

  const refreshConfigs = useCallback(async () => {
    if (!isAuthenticated) return;
    await quiet(fetchConfigs)();
  }, [isAuthenticated, quiet, fetchConfigs]);

  const refreshMonitoringStats = useCallback(async () => {
    if (!isAuthenticated) return;
    await quiet(fetchMonitoringStats)();
  }, [isAuthenticated, quiet, fetchMonitoringStats]);

  const refreshAll = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    const results = await Promise.allSettled([
      fetchTelemetry(),
      fetchQueries(),
      fetchDevices(),
      fetchServices(),
      fetchConfigs(),
      fetchMonitoringStats()
    ]);
    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length === results.length) {
      setError('Backend link offline — showing last known data');
    } else {
      setError(null);
    }
    setLoading(false);
  }, [isAuthenticated, fetchTelemetry, fetchQueries, fetchDevices, fetchServices, fetchConfigs, fetchMonitoringStats]);

  // Initial load
  useEffect(() => {
    if (isAuthenticated) {
      void refreshAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // Telemetry loop – paused while the tab is hidden, resumes with an immediate refresh
  useEffect(() => {
    if (!isAuthenticated) return;
    let timer: number | undefined;
    let inFlight = false;

    const tick = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      const [t, q] = await Promise.allSettled([fetchTelemetry(), fetchQueries()]);
      setError(t.status === 'rejected' && q.status === 'rejected' ? 'Backend link offline — showing last known data' : null);
      inFlight = false;
    };

    const start = () => {
      window.clearInterval(timer);
      timer = window.setInterval(tick, POLL_MS);
    };
    const onVisibility = () => {
      if (!document.hidden) {
        void tick();
      }
    };

    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAuthenticated, fetchTelemetry, fetchQueries]);

  // Refresh monitoring when selected device changes
  useEffect(() => {
    if (selectedDeviceId && isAuthenticated) {
      void quiet(fetchMonitoring)(selectedDeviceId);
    }
  }, [selectedDeviceId, isAuthenticated, quiet, fetchMonitoring]);

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) || devices[0] || null;

  const selectDevice = (id: string) => {
    playBeep(900, 0.05);
    setSelectedDeviceId(id);
  };

  /** Run a mutation, report failures as a toast instead of an unhandled rejection. */
  const act = async (label: string, fn: () => Promise<unknown>, successMsg?: string): Promise<boolean> => {
    try {
      await fn();
      if (successMsg) toast.success(successMsg);
      return true;
    } catch (err) {
      toast.error(`${label}: ${errMsg(err)}`);
      return false;
    }
  };

  const toggleKillswitch = async () => {
    const nextState = !telemetry?.emergencyKillswitch;
    if (nextState) playAlarm();
    else playBeep(1200, 0.1);
    const ok = await act(
      'Killswitch',
      () => ApiClient.toggleKillswitch(nextState),
      nextState ? 'KILLSWITCH ENGAGED — all DNS traffic is being dropped' : 'Killswitch released — filtering restored'
    );
    if (ok) await quiet(fetchTelemetry)();
  };

  const toggleDeviceBypass = async (id: string, bypassed: boolean) => {
    playBeep(bypassed ? 500 : 900, 0.08);
    const ok = await act('Bypass', () => ApiClient.toggleBypass(id, bypassed), bypassed ? 'Carrier bypass enabled' : 'Proxy shield restored');
    if (ok) await quiet(fetchDevices)();
  };

  const setAllowThreats = async (id: string, allowed: boolean) => {
    playBeep(allowed ? 500 : 900, 0.08);
    const ok = await act('Malware protection', () => ApiClient.setAllowThreats(id, allowed), allowed ? 'Threats allowed on this device' : 'Malware protection restored');
    if (ok) await quiet(fetchDevices)();
  };

  const freezeDevice = async (id: string, minutes: number) => {
    playAlarm();
    const ok = await act(
      'Curfew',
      () => ApiClient.freezeDevice(id, minutes),
      minutes > 0 ? `Lockdown engaged for ${minutes} min` : 'Lockdown released'
    );
    if (ok) await quiet(fetchDevices)();
  };

  const addDevice = async (name: string, kind: DeviceKind) => {
    let id: string | undefined;
    const ok = await act('Add device', async () => { id = (await ApiClient.createDevice(name, kind)).id; }, `Device "${name}" created — open its QR to onboard it`);
    if (ok) {
      await quiet(fetchDevices)();
      if (id) setSelectedDeviceId(id);
    }
    return ok;
  };

  const removeDevice = async (id: string) => {
    const ok = await act('Remove device', () => ApiClient.deleteDevice(id), 'Device removed');
    if (ok) await quiet(fetchDevices)();
    return ok;
  };

  const setDeviceCurfew = async (id: string, curfew: { enabled: boolean; startHour: number; endHour: number }) => {
    const ok = await act('Curfew schedule', () => ApiClient.setCurfew(id, curfew), curfew.enabled ? `Curfew ${curfew.startHour}:00–${curfew.endHour}:00 saved` : 'Scheduled curfew disabled');
    if (ok) await quiet(fetchDevices)();
    return ok;
  };

  const toggleUniversalService = async (serviceId: string) => {
    playBeep(850, 0.04);
    const previous = blockedServices;
    const updated = previous.includes(serviceId) ? previous.filter((s) => s !== serviceId) : [...previous, serviceId];
    setBlockedServices(updated); // optimistic
    const ok = await act('Global block', () => ApiClient.updateBlockedServices(updated));
    if (!ok) {
      setBlockedServices(previous); // revert on failure
      return;
    }
    await quiet(fetchTelemetry)();
  };

  const addUniversalWebsite = async (domain: string) => {
    playBeep(950, 0.05);
    const ok = await act('Add domain', () => ApiClient.addUniversalWebsite(domain), `${domain} blocked globally`);
    if (ok) await quiet(fetchServices)();
  };

  const removeUniversalWebsite = async (domain: string) => {
    playBeep(650, 0.06);
    const ok = await act('Remove domain', () => ApiClient.removeUniversalWebsite(domain), `${domain} released`);
    if (ok) await quiet(fetchServices)();
  };

  const toggleDeviceService = async (deviceId: string, serviceId: string) => {
    playBeep(850, 0.04);
    const dev = devices.find((d) => d.id === deviceId);
    if (!dev) return;

    const current = dev.blockedServices || [];
    const updated = current.includes(serviceId) ? current.filter((s) => s !== serviceId) : [...current, serviceId];

    // optimistic
    setDevices((list) => list.map((d) => (d.id === deviceId ? { ...d, blockedServices: updated } : d)));
    const ok = await act('Restriction', () => ApiClient.updateDeviceRules(deviceId, updated, dev.customRules || []));
    await quiet(fetchDevices)(); // reconcile (also reverts on failure)
    if (ok && selectedIdRef.current === deviceId) await quiet(fetchMonitoring)(deviceId);
  };

  const updateDeviceRules = async (deviceId: string, services: string[], customRules: string[]) => {
    playBeep(950, 0.05);
    const ok = await act('Rules', () => ApiClient.updateDeviceRules(deviceId, services, customRules));
    if (ok) await quiet(fetchDevices)();
  };

  const updateDeviceSplash = async (deviceId: string, splash: CustomSplashConfig) => {
    playBeep(1000, 0.06);
    const ok = await act('Splash deploy', () => ApiClient.updateSplashConfig(deviceId, splash), 'Splash page deployed');
    if (ok) await quiet(fetchDevices)();
  };

  const saveConfig = async (item: Partial<SystemConfigItem>) => {
    playBeep(950, 0.05);
    let runtime: RuntimeConfig | undefined;
    const ok = await act(
      'Save directive',
      async () => {
        const res = await ApiClient.upsertConfig(item);
        runtime = res.runtime;
      },
      `${item.key ?? 'Directive'} saved`
    );
    if (runtime) setRuntimeConfig(runtime);
    if (ok) await quiet(fetchConfigs)();
    if (!ok) throw new Error('save failed'); // lets the editor modal stay open
  };

  const deleteConfig = async (key: string) => {
    playBeep(650, 0.06);
    let runtime: RuntimeConfig | undefined;
    const ok = await act(
      'Delete directive',
      async () => {
        const res = await ApiClient.deleteConfig(key);
        runtime = res.runtime;
      },
      `${key} removed`
    );
    if (runtime) setRuntimeConfig(runtime);
    if (ok) await quiet(fetchConfigs)();
  };

  const purgeDeviceLogs = async (deviceId: string, olderThanDays?: number): Promise<PurgeResult> => {
    playBeep(920, 0.08);
    const result = await ApiClient.purgeDeviceMonitoring(deviceId, olderThanDays);
    await quiet(fetchMonitoringStats)();
    if (selectedIdRef.current === deviceId) await quiet(fetchMonitoring)(deviceId);
    await quiet(fetchQueries)();
    return result;
  };

  const purgeGlobalLogs = async (options: { deviceId?: string; clientIp?: string; olderThanDays?: number }): Promise<PurgeResult> => {
    playBeep(920, 0.08);
    const result = await ApiClient.purgeGlobalMonitoring(options);
    await quiet(fetchMonitoringStats)();
    if (selectedIdRef.current) await quiet(fetchMonitoring)(selectedIdRef.current);
    await quiet(fetchQueries)();
    return result;
  };

  return (
    <DashboardContext.Provider
      value={{
        telemetry,
        devices,
        selectedDevice,
        selectedMonitoring,
        queries,
        blockedServices,
        customWebsites,
        systemConfigs,
        runtimeConfig,
        activeTab,
        soundEnabled,
        crtEnabled,
        qrModalOpen,
        loading,
        error,
        isAuthenticated,
        operator,
        login,
        logout,
        setActiveTab,
        setSoundEnabled,
        setCrtEnabled,
        setQrModalOpen,
        selectDevice,
        toggleKillswitch,
        toggleDeviceBypass,
        setAllowThreats,
        freezeDevice,
        addDevice,
        removeDevice,
        setDeviceCurfew,
        toggleUniversalService,
        addUniversalWebsite,
        removeUniversalWebsite,
        toggleDeviceService,
        updateDeviceRules,
        updateDeviceSplash,
        saveConfig,
        deleteConfig,
        refreshConfigs,
        monitoringStorageStats,
        refreshMonitoringStats,
        purgeDeviceLogs,
        purgeGlobalLogs,
        refreshAll,
        playBeep
      }}
    >
      {children}
    </DashboardContext.Provider>
  );
};

export const useDashboard = (): DashboardContextType => {
  const context = useContext(DashboardContext);
  if (!context) {
    throw new Error('useDashboard must be used within a DashboardProvider');
  }
  return context;
};
