import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, Smartphone, Shield, Download, AlertTriangle, ArrowRight } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { Modal } from '../common/Modal.js';
import { useToast } from '../common/Toast.js';
import { copyText } from '../../lib/utils.js';

export const QrModal: React.FC = () => {
  const { qrModalOpen, setQrModalOpen, selectedDevice, runtimeConfig, setActiveTab } = useDashboard();
  const toast = useToast();
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [qrSrc, setQrSrc] = useState<string | null>(null);
  const [qrFailed, setQrFailed] = useState(false);

  const vpsIp = runtimeConfig?.vpsIp || '';
  const wgPort = runtimeConfig?.wgPort || 51820;
  const dohUrl = runtimeConfig?.dohUrl || (vpsIp ? `https://${vpsIp}/dns-query` : 'https://YOUR_VPS_IP/dns-query');
  const wgDns = runtimeConfig?.wireguardDns || '10.2.0.100';

  const wireguardConfig = `[Interface]
PrivateKey = <DEVICE_PRIVATE_KEY>
Address = ${selectedDevice?.ip || '10.8.0.2'}/24
DNS = ${wgDns}

[Peer]
PublicKey = <SERVER_PUBLIC_KEY>
Endpoint = ${vpsIp || 'YOUR_VPS_IP'}:${wgPort}
AllowedIPs = 0.0.0.0/0, ::/0
PersistentKeepalive = 25`;

  // Rendered locally – the config never leaves the browser (it used to be sent to api.qrserver.com).
  useEffect(() => {
    if (!qrModalOpen) return;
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

  const download = () => {
    const blob = new Blob([wireguardConfig], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(selectedDevice?.name || 'client').replace(/[^a-z0-9_-]+/gi, '_')}.conf`;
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
        {!vpsIp && (
          <div role="alert" className="p-2.5 bg-cyber-red/10 border border-cyber-red/50 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-cyber-red text-[11px]">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-none" aria-hidden /> VPS public IP is not configured.
            </span>
            <button
              type="button"
              onClick={() => {
                close();
                setActiveTab('configs');
              }}
              className="inline-flex items-center font-bold underline hover:text-white min-h-8"
            >
              Configure in Matrix <ArrowRight className="w-3 h-3 ml-1" aria-hidden />
            </button>
          </div>
        )}

        <div role="note" className="p-2.5 bg-cyber-amber/10 border border-cyber-amber/40 rounded-sm text-cyber-amber text-[11px] leading-relaxed">
          This is a <b>template</b>: the key fields are placeholders. Generate the real per-device keys in wg-easy, or paste yours in before importing.
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-4">
          <div className="flex flex-col items-center justify-center p-3 rounded-sm bg-black/40 border border-cyber-line">
            <div className="w-44 h-44 bg-white p-1.5 rounded-sm flex items-center justify-center">
              {qrSrc && !qrFailed ? (
                <img src={qrSrc} alt="QR code of the WireGuard configuration template" className="w-full h-full object-contain" style={{ imageRendering: 'pixelated' }} />
              ) : (
                <span className="text-[10px] text-slate-600 text-center px-2">{qrFailed ? 'QR generation failed' : 'Rendering…'}</span>
              )}
            </div>
            <span className="text-[10px] text-cyber-mu mt-2 text-center">Rendered locally · scan in the WireGuard app</span>
          </div>

          <div className="min-w-0 space-y-3">
            <div>
              <span className="cp-label block mb-1.5">Encrypted DNS (DoH / iOS profile)</span>
              <div className="flex items-center gap-2 bg-black/40 border border-cyber-line p-2 rounded-sm">
                <span className="truncate text-cyber-green text-[11px] flex-1 select-all">{dohUrl}</span>
                <button type="button" onClick={() => doCopy(dohUrl, 'doh')} className="p-2 -m-1 text-cyber-mu hover:text-white" aria-label="Copy DoH URL">
                  {copiedType === 'doh' ? <Check className="w-3.5 h-3.5 text-cyber-green" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <span className="cp-label block mb-1.5">WireGuard client file</span>
              <pre tabIndex={0} className="bg-black/40 border border-cyber-line p-2 rounded-sm text-[10.5px] text-cyber-mu h-28 overflow-auto whitespace-pre select-all">
                {wireguardConfig}
              </pre>
            </div>

            <div className="flex flex-col xs:flex-row gap-2">
              <button type="button" className="cp-btn flex-1" data-tone="cyan" onClick={() => doCopy(wireguardConfig, 'wg')}>
                {copiedType === 'wg' ? <Check className="w-3.5 h-3.5" aria-hidden /> : <Copy className="w-3.5 h-3.5" aria-hidden />} {copiedType === 'wg' ? 'Copied' : 'Copy config'}
              </button>
              <button type="button" className="cp-btn flex-1" data-tone="ghost" onClick={download}>
                <Download className="w-3.5 h-3.5" aria-hidden /> Download
              </button>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-cyber-line text-[10px] text-cyber-mu flex flex-col xs:flex-row xs:items-center justify-between gap-1">
          <span className="flex items-center gap-1.5">
            <Shield className="w-3 h-3 text-cyber-green" aria-hidden /> WireGuard · ChaCha20-Poly1305
          </span>
          <span className="text-cyber-cyan">Assigned IP: {selectedDevice?.ip || '10.8.0.2'}</span>
        </div>
      </div>
    </Modal>
  );
};
