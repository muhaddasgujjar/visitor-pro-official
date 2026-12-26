'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '~/components/ui';
import { t, type TranslationKey } from '~/i18n';

import { toJpeg } from './photo';

type Props = {
  label: string;
  /** The section's title already says it. */
  labelHidden?: boolean;
  hint: string;
  /** Which camera a phone or tablet opens; a computer uses the one it has. */
  facing: 'user' | 'environment';
  value: Blob | null;
  onChange: (photo: Blob | null) => void;
  error?: string | null;
};

const stop = (s: MediaStream | null) => s?.getTracks().forEach((track) => track.stop());

function cameraProblem(e: unknown): TranslationKey {
  const name = e instanceof Error ? e.name : '';
  if (name === 'NotAllowedError') return 'walkIn.camera.blocked';
  if (name === 'NotFoundError') return 'walkIn.camera.none';
  return 'walkIn.camera.failed';
}

/** The chosen photo. Its address lives only as long as the picture is on the page. */
function Preview({ photo, alt }: { photo: Blob; alt: string }) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(photo);
    if (img.current) img.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  // eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimize
  return <img ref={img} alt={alt} className="h-full w-full object-contain" />;
}

/** One photo from the computer's camera or from a file, shown before it is sent. */
export function PhotoField({ label, labelHidden = false, hint, facing, value, onChange, error }: Props) {
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<TranslationKey | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The camera is on only while its picture is on the page.
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
    return () => stop(stream);
  }, [stream]);

  async function openCamera() {
    setProblem(null);
    setReady(false);
    setBusy(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('No camera support');
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false });
      // The page was left while the browser was asking.
      if (mounted.current) setStream(s);
      else stop(s);
    } catch (e) {
      setProblem(cameraProblem(e));
    } finally {
      setBusy(false);
    }
  }

  async function take(source: Blob | HTMLVideoElement) {
    setProblem(null);
    setBusy(true);
    try {
      const photo = await toJpeg(source);
      if (!mounted.current) return;
      onChange(photo);
      setStream(null);
    } catch {
      setProblem('walkIn.photo.unreadable');
    } finally {
      setBusy(false);
    }
  }

  const message = problem ? t(problem) : error;
  return (
    <div role="group" aria-labelledby={`${id}-label`} aria-describedby={`${id}-msg`} tabIndex={-1} data-invalid={error ? '' : undefined} className="outline-none">
      <p id={`${id}-label`} className={labelHidden ? 'sr-only' : 'mb-1.5 text-sm font-bold text-ink-soft'}>
        {label}
      </p>
      <div className={`flex h-[210px] items-center justify-center overflow-hidden rounded-2xl border ${error ? 'border-danger' : 'border-border-strong'} ${stream ? 'bg-navy' : 'bg-row'}`}>
        {stream ? (
          <video ref={video} autoPlay playsInline muted aria-label={t('walkIn.camera.live')} onLoadedData={() => setReady(true)} className="h-full w-full object-contain" />
        ) : value ? (
          <Preview photo={value} alt={t('walkIn.photo.preview', { label })} />
        ) : (
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="text-muted-light" aria-hidden>
            {facing === 'environment' ? (
              <>
                <rect x="3" y="5" width="18" height="14" rx="2.5" />
                <circle cx="8.5" cy="11" r="2" />
                <path d="M5.5 16c.3-1.6 1.5-2.5 3-2.5s2.7.9 3 2.5M14.5 10H18M14.5 13.5H18" />
              </>
            ) : (
              <>
                <circle cx="12" cy="9" r="4" />
                <path d="M4.5 20c0-3.9 3.3-6.5 7.5-6.5s7.5 2.6 7.5 6.5" />
              </>
            )}
          </svg>
        )}
      </div>
      <p id={`${id}-msg`} aria-live="polite" className={`mt-1.5 text-xs ${message ? 'font-bold text-danger' : 'font-semibold text-muted'}`}>
        {message ?? hint}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2.5">
        {stream ? (
          <>
            <Button disabled={!ready || busy} onClick={() => video.current && void take(video.current)}>
              {t('walkIn.photo.take')}
            </Button>
            <Button variant="ghost" onClick={() => setStream(null)}>
              {t('walkIn.photo.cancel')}
            </Button>
          </>
        ) : (
          <>
            <Button variant="soft" disabled={busy} aria-describedby={`${id}-label`} onClick={() => void openCamera()}>
              {t(value ? 'walkIn.photo.retake' : 'walkIn.photo.camera')}
            </Button>
            <Button variant="ghost" disabled={busy} aria-describedby={`${id}-label`} onClick={() => file.current?.click()}>
              {t('walkIn.photo.file')}
            </Button>
            {value && (
              <Button variant="ghost" disabled={busy} aria-describedby={`${id}-label`} onClick={() => onChange(null)}>
                {t('walkIn.photo.remove')}
              </Button>
            )}
          </>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          aria-label={label}
          onChange={(e) => {
            const f = e.target.files?.[0];
            // Lets the same file be picked again.
            e.target.value = '';
            if (f) void take(f);
          }}
        />
      </div>
    </div>
  );
}
