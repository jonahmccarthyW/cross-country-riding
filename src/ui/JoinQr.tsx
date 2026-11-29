// QR code with the address other phones should open to join this game.
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1', '[::1]'];

/**
 * The address to share. If this page was opened by its network address (or a
 * public tunnel), that same address works for everyone. If it was opened as
 * localhost, ask the server for the laptop's Wi-Fi address and keep the same port.
 */
async function joinUrl(): Promise<string | null> {
  if (!LOCAL_HOSTS.includes(location.hostname)) return location.origin;
  try {
    const res = await fetch('/api/lan', { cache: 'no-store' });
    const { ips } = (await res.json()) as { ips: string[] };
    if (!ips.length) return null;
    const port = location.port ? `:${location.port}` : '';
    return `${location.protocol}//${ips[0]}${port}`;
  } catch {
    return null;
  }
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
