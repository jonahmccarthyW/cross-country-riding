// QR code with the link other phones open to join this room.
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

/** `path` is the start of the join link: /j for a race. */
export function JoinQr({ code, path = '/j' }: { code: string; path?: string }) {
  const url = `${location.origin}${path}/${code}`;
  const [img, setImg] = useState('');

  useEffect(() => void QRCode.toDataURL(url, { margin: 1, width: 320 }).then(setImg), [url]);

  if (!img) return null;
  return (
    <div className="panel join-qr">
      <img src={img} alt={`QR code to join: ${url}`} />
      <span className="join-label">Scan to join</span>
      <span className="join-url">{url.replace(/^https?:\/\//, '')}</span>
    </div>
  );
}
