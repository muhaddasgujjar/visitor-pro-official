'use client';

import Link from 'next/link';
import QRCode from 'qrcode';
import { useEffect, useRef } from 'react';

import type { CreateVisitResponse } from '@/api/schema';

import { DetailRow } from '~/components/drawer';
import { Avatar, Button, buttonClass, Card, ErrorState } from '~/components/ui';
import { ShareLink } from '~/features/invites/share-link';
import { t } from '~/i18n';
import { dateTime } from '~/lib/format';

import { useSendPass } from './queries';

/** The pass's code as one SVG path, one unit per cell. */
function PassCode({ token, label }: { token: string; label: string }) {
  const { data, size } = QRCode.create(token).modules;
  const path = Array.from(data, (cell, i) => (cell ? `M${i % size} ${Math.floor(i / size)}h1v1h-1z` : '')).join('');
  return (
    // Four empty cells around the code, which scanners need.
    <svg role="img" aria-label={label} viewBox={`-4 -4 ${size + 8} ${size + 8}`} shapeRendering="crispEdges" className="h-auto w-full max-w-[260px] rounded-2xl border border-border bg-white">
      <path d={path} fill="#0b1530" />
    </svg>
  );
}

function SendPass({ passId, phone }: { passId: string; phone: string }) {
  const send = useSendPass(passId);
  const r = send.data;
  return (
    <div className="mt-5 border-t border-surface-tint pt-5">
      <p className="text-sm font-bold">{t('walkIn.send', { phone })}</p>
      <div className="mt-2.5 flex flex-wrap gap-2.5">
        {(['whatsapp', 'sms'] as const).map((channel) => (
          <Button key={channel} variant="soft" disabled={send.isPending} onClick={() => send.mutate(channel)}>
            {send.isPending && send.variables === channel ? t('walkIn.sending') : t(channel === 'whatsapp' ? 'walkIn.byWhatsapp' : 'walkIn.bySms')}
          </Button>
        ))}
      </div>
      <div role="status">
        {r && (
          <div className="mt-3 rounded-control bg-success-soft px-4 py-3 text-sm font-semibold text-success">
            {r.share ? (
              <>
                <p>{t('walkIn.sendReady')}</p>
                <ShareLink share={r.share} />
              </>
            ) : (
              <p>{t('walkIn.sent', { channel: t(`invites.channel.${r.deliveredVia}`) })}</p>
            )}
          </div>
        )}
      </div>
      {send.isError && <ErrorState error={send.error} className="mt-3 p-2" />}
    </div>
  );
}

/** The visitor is checked in: their pass, ready to scan or to send. */
export function IssuedPass({ result, onAnother }: { result: CreateVisitResponse; onAnother: () => void }) {
  const { visit, pass } = result;
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
    window.scrollTo?.({ top: 0 });
  }, []);
  return (
    <Card className="mx-auto max-w-[860px] p-6 sm:p-8">
      <div className="grid gap-8 md:grid-cols-[260px_minmax(0,1fr)]">
        <div className="flex justify-center md:block">
          <PassCode token={pass.qrToken} label={t('walkIn.qr', { pass: pass.number })} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-3.5">
            <Avatar name={visit.visitor.name} size={48} />
            <h2 ref={title} tabIndex={-1} className="min-w-0 text-[22px] font-extrabold leading-tight tracking-[-0.02em] outline-none">
              {t('walkIn.done', { name: visit.visitor.name })}
            </h2>
          </div>
          <p className="mt-3 mb-4 text-sm font-semibold text-muted">{t('walkIn.doneBody', { pass: pass.number })}</p>
          <dl>
            <DetailRow label={t('walkIn.passNumber')}>{pass.number}</DetailRow>
            <DetailRow label={t('walkIn.host')}>{visit.hostName ?? '—'}</DetailRow>
            <DetailRow label={t('walkIn.purpose')}>{visit.purpose}</DetailRow>
            <DetailRow label={t('walkIn.validUntil')}>{dateTime(pass.validTo)}</DetailRow>
          </dl>
          <SendPass passId={pass.id} phone={visit.visitor.phone} />
        </div>
      </div>
      <div className="mt-7 flex flex-wrap gap-2.5 border-t border-surface-tint pt-6">
        <Button onClick={onAnother}>{t('walkIn.another')}</Button>
        <Link href="/visitors" className={buttonClass('soft')}>
          {t('walkIn.toVisitors')}
        </Link>
      </div>
    </Card>
  );
}
