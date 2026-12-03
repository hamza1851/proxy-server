import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, Smartphone, Shield, Download, AlertTriangle, ArrowRight } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { Modal } from '../common/Modal.js';
import { useToast } from '../common/Toast.js';
import { copyText } from '../../lib/utils.js';
import { ApiClient } from '../../services/apiClient.js';
import { DnsSetup } from '../../types/index.js';

export const QrModal: React.FC = () => {
  const { qrModalOpen, setQrModalOpen, selectedDevice, runtimeConfig, setActiveTab } = useDashboard();
  const toast = useToast();
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [qrSrc, setQrSrc] = useState<string | null>(null);
  const [qrFailed, setQrFailed] = useState(false);

  const vpsIp = runtimeConfig?.vpsIp || '';
  const [wireguardConfig, setWireguardConfig] = useState('');
  const [dnsSetup, setDnsSetup] = useState<DnsSetup | null>(null);
  const [cfgError, setCfgError] = useState<string | null>(null);
  const isDns = selectedDevice?.kind === 'dns';

  // Real config (this peer's keys from wg-easy, or a no-app device's DNS setup), fetched on demand and never cached.
  useEffect(() => {
    if (!qrModalOpen || !selectedDevice) return;
    let cancelled = false;
    setWireguardConfig('');
    setDnsSetup(null);
    setCfgError(null);
    const load = isDns
      ? ApiClient.getDnsSetup(selectedDevice.id).then((d) => !cancelled && setDnsSetup(d))
      : ApiClient.getWireGuardConfig(selectedDevice.id).then((c) => !cancelled && setWireguardConfig(c));
    load.catch((e) => !cancelled && setCfgError(e instanceof Error ? e.message : 'Could not load config'));
    return () => {
      cancelled = true;
    };
  }, [qrModalOpen, selectedDevice?.id, runtimeConfig?.vpsIp]);

  // Rendered locally – the config never leaves the browser (it used to be sent to api.qrserver.com).
  useEffect(() => {
    if (!qrModalOpen || !wireguardConfig) {
      setQrSrc(null);
      return;
    }
    let cancelled = false;
    setQrFailed(false);
    QRCode.toDataURL(wireguardConfig, { errorCorrectionLevel: 'M', margin: 1, width: 320, color: { dark: '#04070a', light: '#ffffff' } })
      .then((url) => !cancelled && setQrSrc(url))
      .catch(() => !cancelled && setQrFailed(true));
    return () => {
      cancelled = true;
    };
  }, [qrModalOpen, wireguardConfig]);

  const doCopy = async (text: string, type: string) => {
    const ok = await copyText(text);
    if (!ok) {
      toast.error('Copy failed — select the text and copy it manually.');
      return;
    }
    setCopiedType(type);
    window.setTimeout(() => setCopiedType((t) => (t === type ? null : t)), 2000);
  };

  const download = (content: string, type: string, ext: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(selectedDevice?.name || 'client').replace(/[^a-z0-9_-]+/gi, '_')}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const close = () => setQrModalOpen(false);

  return (
    <Modal
      open={qrModalOpen}
      onClose={close}
      title={`Client onboarding // ${selectedDevice?.name || 'new device'}`}
      icon={<Smartphone className="w-4 h-4" aria-hidden />}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4 text-xs">
        {(cfgError || (!isDns && !vpsIp)) && (
          <div role="alert" className="p-2.5 bg-cyber-red/10 border border-cyber-red/50 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-cyber-red text-[11px]">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-none" aria-hidden /> {cfgError || 'VPS public IP is not configured.'}
            </span>
            <button
              type="button"
              onClick={() => {
                close();
                setActiveTab('configs');
              }}
              className="inline-flex items-center font-bold underline hover:text-white min-h-8"
            >
              Open Config <ArrowRight className="w-3 h-3 ml-1" aria-hidden />
            </button>
          </div>
        )}

        {!selectedDevice ? (
          <p className="text-center py-6 text-cyber-mu">Select a device in the roster first (or add one), then open this window again.</p>
        ) : isDns ? (
          <div className="space-y-3">
            <div>
              <span className="cp-label block mb-1.5">Android 9+ · Settings › Network › Private DNS › Private DNS provider hostname</span>
              <div className="flex gap-2">
                <code className="flex-1 min-w-0 bg-black/40 border border-cyber-line p-2 rounded-sm text-cyber-cyan break-all select-all">{dnsSetup?.androidHostname || (cfgError ? '' : 'Loading…')}</code>
                <button type="button" className="cp-btn" data-tone="cyan" onClick={() => dnsSetup && doCopy(dnsSetup.androidHostname, 'android')} disabled={!dnsSetup}>
                  {copiedType === 'android' ? <Check className="w-3.5 h-3.5" aria-hidden /> : <Copy className="w-3.5 h-3.5" aria-hidden />} {copiedType === 'android' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <div>
              <span className="cp-label block mb-1.5">iPhone · open the downloaded profile, then Settings › Profile Downloaded › Install</span>
              <button type="button" className="cp-btn" data-tone="cyan" onClick={() => dnsSetup && download(dnsSetup.iosProfile, 'application/x-apple-aspen-config', 'mobileconfig')} disabled={!dnsSetup}>
                <Download className="w-3.5 h-3.5" aria-hidden /> Download iPhone profile
              </button>
            </div>
            <p className="text-cyber-mu">No app needed. If the server is ever down, the phone has no internet until Private DNS is set back to Automatic (Android) or the profile is removed (iPhone).</p>
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-4">
          <div className="flex flex-col items-center justify-center p-3 rounded-sm bg-black/40 border border-cyber-line">
            <div className="w-44 h-44 bg-white p-1.5 rounded-sm flex items-center justify-center">
              {qrSrc && !qrFailed ? (
                <img src={qrSrc} alt="QR code of this device's WireGuard configuration" className="w-full h-full object-contain" style={{ imageRendering: 'pixelated' }} />
              ) : (
                <span className="text-[10px] text-slate-600 text-center px-2">{qrFailed ? 'QR generation failed' : 'Rendering…'}</span>
              )}
            </div>
            <span className="text-[10px] text-cyber-mu mt-2 text-center">Rendered locally · scan in the WireGuard app</span>
          </div>

          <div className="min-w-0 space-y-3">
            <div>
              <span className="cp-label block mb-1.5">WireGuard client file</span>
              <pre tabIndex={0} className="bg-black/40 border border-cyber-line p-2 rounded-sm text-[10.5px] text-cyber-mu h-28 overflow-auto whitespace-pre select-all">
                {wireguardConfig || (cfgError ? '' : 'Loading…')}
              </pre>
            </div>

            <div className="flex flex-col xs:flex-row gap-2">
              <button type="button" className="cp-btn flex-1" data-tone="cyan" onClick={() => doCopy(wireguardConfig, 'wg')} disabled={!wireguardConfig}>
                {copiedType === 'wg' ? <Check className="w-3.5 h-3.5" aria-hidden /> : <Copy className="w-3.5 h-3.5" aria-hidden />} {copiedType === 'wg' ? 'Copied' : 'Copy config'}
              </button>
              <button type="button" className="cp-btn flex-1" data-tone="ghost" onClick={() => download(wireguardConfig, 'text/plain', 'conf')} disabled={!wireguardConfig}>
                <Download className="w-3.5 h-3.5" aria-hidden /> Download
              </button>
            </div>
          </div>
        </div>
        )}

        <div className="pt-3 border-t border-cyber-line text-[10px] text-cyber-mu flex flex-col xs:flex-row xs:items-center justify-between gap-1">
          <span className="flex items-center gap-1.5">
            <Shield className="w-3 h-3 text-cyber-green" aria-hidden /> {isDns ? 'DNS-over-TLS / DNS-over-HTTPS' : 'WireGuard · ChaCha20-Poly1305'}
          </span>
          <span className="text-cyber-cyan">{isDns ? 'ClientID' : 'Assigned IP'}: {selectedDevice?.ip || '—'}</span>
        </div>
      </div>
    </Modal>
  );
};
