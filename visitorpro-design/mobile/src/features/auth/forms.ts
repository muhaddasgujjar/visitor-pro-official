import { z } from 'zod';

import { t } from '@/i18n';

/** Form rules shared by the account screens. Messages go through i18n. */
export const usernameRule = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._]{3,30}$/, { error: () => t('validation.username') });
export const passwordRule = z.string().min(8, { error: () => t('validation.password') });
export const nameRule = z.string().trim().min(2, { error: () => t('validation.name') });
export const phoneRule = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\+?[\d\s-]{7,18}$/.test(v), { error: () => t('validation.phone') });

export const loginSchema = z.object({
  username: z.string().trim().min(1, { error: () => t('validation.required') }),
  password: z.string().min(1, { error: () => t('validation.required') }),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const signupSchema = z.object({
  name: nameRule,
  username: usernameRule,
  email: z.email({ error: () => t('validation.email') }),
  password: passwordRule,
});
export type SignupValues = z.infer<typeof signupSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { error: () => t('validation.required') }),
    newPassword: passwordRule,
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], error: () => t('validation.passwordMatch') })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], error: () => t('validation.passwordSame') });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

/** Typed on a phone keyboard: spaces and capitals around the address are forgiven. */
/** Username or email: anything with an @ must be a valid email. */
export const forgotSchema = z.object({
  login: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, { error: () => t('forgot.loginRequired') })
    .refine((v) => !v.includes('@') || z.email().safeParse(v).success, { error: () => t('validation.email') }),
});
export type ForgotValues = z.infer<typeof forgotSchema>;
/** The request body for what was typed. */
export const forgotBody = (login: string) => (login.includes('@') ? { email: login } : { username: login });

export const resetSchema = z
  .object({ newPassword: passwordRule, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], error: () => t('validation.passwordMatch') });
export type ResetValues = z.infer<typeof resetSchema>;

/** Organization codes look like CTP-4821. */
export const joinSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,6}-[A-Z0-9]{3,6}$/, { error: () => t('validation.code') }),
});
export type JoinValues = z.infer<typeof joinSchema>;
