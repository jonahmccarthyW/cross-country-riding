// QR code with the address other phones should open to join this game.
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1', '[::1]'];

/**
 * The address to share. When the server runs with a public tunnel address, that one works for
 * everyone, anywhere. Otherwise, if this page was opened by its network address, that same address
 * works on the Wi-Fi; if it was opened as localhost, use the laptop's Wi-Fi address and the same port.
 */
async function joinUrl(): Promise<string | null> {
  let info: { ips: string[]; publicUrl?: string | null } = { ips: [] };
  try {
    const res = await fetch('/api/lan', { cache: 'no-store' });
    info = (await res.json()) as typeof info;
  } catch {
    // server unreachable: fall back to this page's address
  }
  if (info.publicUrl) return info.publicUrl;
  if (!LOCAL_HOSTS.includes(location.hostname)) return location.origin;
  if (!info.ips.length) return null;
  const port = location.port ? `:${location.port}` : '';
  return `${location.protocol}//${info.ips[0]}${port}`;
}

export function JoinQr() {
  const [join, setJoin] = useState<{ url: string; img: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const url = await joinUrl();
      if (!url) return;
      const img = await QRCode.toDataURL(url, { margin: 1, width: 320 });
      if (!cancelled) setJoin({ url, img });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!join) return null;
  return (
    <div className="join-qr">
      <img src={join.img} alt={`QR code to join: ${join.url}`} />
      <span className="join-label">Scan to join</span>
      <span className="join-url">{join.url.replace(/^https?:\/\//, '')}</span>
    </div>
  );
}
