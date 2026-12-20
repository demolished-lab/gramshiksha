import { useEffect, useState } from 'react';
import { inspectLocalAi, requestLocalAiStorage, type LocalAiCapabilities } from '../localAi';

export default function LocalAiCard() {
  const [capabilities, setCapabilities] = useState<LocalAiCapabilities | null>(null);
  const [message, setMessage] = useState('Checking this device…');

  useEffect(() => {
    void inspectLocalAi().then(setCapabilities).catch(() => setMessage('Local AI is unavailable; your lessons still work normally.'));
  }, []);

  const prepare = async () => {
    const granted = await requestLocalAiStorage();
    setMessage(granted
      ? 'Durable storage permission is ready. The model can be added when this build includes the tested WebGPU runtime.'
      : 'Storage permission was not granted. GramShiksha will keep using lightweight offline tools.');
  };

  if (!capabilities) return <div className="card local-ai-card"><strong>On-device study coach</strong><p className="muted">{message}</p></div>;

  return (
    <div className="card local-ai-card">
      <div className="local-ai-heading"><strong>On-device study coach</strong><span className={`badge ${capabilities.state === 'unsupported' ? 'gray' : 'green'}`}>{capabilities.webgpu ? 'WebGPU' : 'lightweight mode'}</span></div>
      <p className="muted">{capabilities.message}</p>
      {capabilities.state === 'available' && (
        <button className="btn small ghost" onClick={() => void prepare()}>Prepare this device</button>
      )}
      {message && message !== 'Checking this device…' && <p className="success" role="status">{message}</p>}
      <p className="local-ai-note">Your lesson data stays in GramShiksha unless you explicitly enable a future online AI option.</p>
    </div>
  );
}
