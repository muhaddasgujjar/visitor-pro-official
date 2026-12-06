import { Inject, Injectable } from '@nestjs/common';

import { ENV, type Env } from '../config/env';
import { OrgKeys } from './org-keys';

/** The API's per-organization keys (see org-keys.ts), wrapped by MASTER_KEY. */
@Injectable()
export class KeysService extends OrgKeys {
  constructor(@Inject(ENV) env: Env) {
    super(env.MASTER_KEY);
  }
}
