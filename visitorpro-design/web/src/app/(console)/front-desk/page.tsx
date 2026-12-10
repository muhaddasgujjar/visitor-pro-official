import type { Metadata } from 'next';

import { FrontDesk } from '~/features/front-desk/front-desk';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('desk.pageTitle') };

/** Full screen, without the sidebar: for a reception display or a touch screen at the desk. */
export default function FrontDeskPage() {
  return <FrontDesk />;
}
