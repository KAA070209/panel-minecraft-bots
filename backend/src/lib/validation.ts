import { z } from 'zod';
import { isValidIpOrCidr } from './ip';
import { PLAN_IDS } from './plans';

/** Versi Bedrock yang dikenal oleh library protokol (bedrock-protocol). */
export const BEDROCK_VERSIONS = [
  '1.21.130',
  '1.21.124',
  '1.21.120',
  '1.21.111',
  '1.21.100',
  '1.21.90',
  '1.21.80',
  '1.21.60',
  '1.21.42',
  '1.21.2',
  '1.21.0',
  '1.20.80'
] as const;

export const MINECRAFT_VERSIONS = [
  '1.21.4',
  '1.21.1',
  '1.21',
  '1.20.6',
  '1.20.4',
  '1.20.2',
  '1.20.1',
  '1.19.4',
  '1.19.2',
  '1.18.2',
  '1.16.5',
  '1.12.2'
] as const;

const host = z
  .string()
  .trim()
  .min(1, 'Host wajib diisi')
  .max(253, 'Host terlalu panjang')
  .regex(/^[A-Za-z0-9._-]+$/, 'Host hanya boleh huruf, angka, titik, dash, dan underscore');

const port = z.coerce.number().int().min(1, 'Port minimal 1').max(65535, 'Port maksimal 65535');

const version = z.string().trim().min(1, 'Versi Minecraft wajib diisi').max(32);

const edition = z.enum(['java', 'bedrock']).default('java');

export const registerSchema = z
  .object({
    name: z.string().trim().min(3, 'Nama minimal 3 karakter').max(40),
    email: z.string().trim().toLowerCase().email('Email tidak valid'),
    password: z.string().min(8, 'Password minimal 8 karakter').max(72),
    confirmPassword: z.string()
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Konfirmasi password tidak cocok',
    path: ['confirmPassword']
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
  /** Tiket sekali pakai setelah user menyetujui login dari IP baru. */
  approvalId: z.string().trim().min(1).max(64).optional()
});

export const loginApprovalDecisionSchema = z.object({
  action: z.enum(['APPROVE', 'DENY'])
});

export const loginApprovalTokenSchema = z.object({
  token: z.string().trim().min(20).max(512),
  action: z.enum(['APPROVE', 'DENY'])
});

export const loginApprovalTokenViewSchema = z.object({
  token: z.string().trim().min(20).max(512)
});

export const loginApprovalIdParamSchema = z.object({
  id: z.string().trim().min(1).max(64)
});

/** Callback OAuth Discord; state sudah diverifikasi lewat cookie httpOnly. */
export const discordCallbackQuerySchema = z.object({
  code: z.string().trim().min(1),
  state: z.string().trim().min(1)
});

/** Selesaikan login Discord setelah persetujuan IP baru. */
export const discordCompleteSchema = z.object({
  approvalId: z.string().trim().min(1).max(64)
});

export const verifyEmailSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email tidak valid'),
  code: z.string().trim().regex(/^\d{6}$/, 'Kode OTP harus 6 digit')
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email tidak valid')
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email tidak valid')
});

export const verifyPasswordResetSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email tidak valid'),
  code: z.string().trim().regex(/^\d{6}$/, 'Kode OTP harus 6 digit')
});

export const resetPasswordSchema = z
  .object({
    resetToken: z.string().trim().min(20, 'Token reset tidak valid').max(2048),
    newPassword: z.string().min(8, 'Password minimal 8 karakter').max(72),
    confirmPassword: z.string()
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Konfirmasi password tidak cocok',
    path: ['confirmPassword']
  });

const allowedIpsSchema = z
  .array(z.string().trim().min(1, 'IP tidak boleh kosong').max(64))
  .max(50, 'Maksimal 50 IP whitelist')
  .refine((ips) => ips.every((ip) => isValidIpOrCidr(ip)), {
    message: 'Setiap entri harus IP atau CIDR yang valid (contoh: 203.0.113.10 atau 10.0.0.0/24)'
  });

const proxyFields = {
  proxyEnabled: z.boolean().optional(),
  proxyType: z.enum(['socks4', 'socks5']).optional(),
  proxyHost: z.string().trim().max(253).regex(/^[A-Za-z0-9._:-]+$/, 'Host proxy tidak valid').nullable().optional(),
  proxyPort: z.coerce.number().int().min(1).max(65535).nullable().optional(),
  proxyUsername: z.string().trim().max(128).nullable().optional(),
  proxyPassword: z.string().max(256).nullable().optional()
};

export const profileSchema = z.object({
  name: z.string().trim().min(3).max(40).optional(),
  email: z.string().trim().toLowerCase().email('Email tidak valid').optional(),
  notificationEnabled: z.boolean().optional(),
  allowedIps: allowedIpsSchema.optional(),
  ...proxyFields
});

export const passwordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8, 'Password minimal 8 karakter').max(72),
    confirmPassword: z.string()
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Konfirmasi password tidak cocok',
    path: ['confirmPassword']
  });

export const serverSchema = z.object({
  name: z.string().trim().min(2, 'Nama server minimal 2 karakter').max(50),
  host,
  port: port.default(25565),
  edition,
  minecraftVersion: version.default('1.21.1')
});

export const botSchemaBase = z.object({
  name: z.string().trim().min(2, 'Nama bot minimal 2 karakter').max(40),
  serverId: z.string().trim().min(1).nullable().optional(),
  host: host.optional(),
  port: port.optional().default(25565),
  edition,
  minecraftVersion: version.default('1.21.1'),
  authMode: z.enum(['offline', 'microsoft']).default('offline'),
  username: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_]{3,16}$/, 'Username 3-16 karakter: huruf, angka, underscore')
    .optional(),
  password: z.string().max(64).optional().default('')
});

export const botSchema = botSchemaBase.refine(
  (data) => data.edition === 'bedrock' || data.authMode === 'microsoft' || (data.password && data.password.length > 0),
  { message: 'Password wajib diisi untuk mode offline (Java).', path: ['password'] }
);

export const botSchemaPartial = botSchemaBase.partial().refine(
  (data) => {
    // For partial updates, only enforce if edition/authMode are being set to a state that requires password
    // and password is being set (or we don't know final state). Be permissive on partial updates.
    const edition = data.edition;
    const authMode = data.authMode;
    if (edition === 'bedrock') return true;
    if (authMode === 'microsoft') return true;
    if (edition === 'java' && authMode === 'offline') {
      return typeof data.password === 'string' && data.password.length > 0;
    }
    // If not fully specified, allow (will be validated on start or with full data)
    return true;
  },
  { message: 'Password wajib diisi untuk mode offline (Java).', path: ['password'] }
);

export const commandSchema = z.object({
  line: z.string().trim().min(1, 'Perintah wajib diisi').max(200)
});

export const selectPlanSchema = z.object({
  plan: z.enum(PLAN_IDS)
});

export const checkoutSchema = z.object({
  plan: z.enum(PLAN_IDS),
  paymentMethod: z.string().trim().min(2).max(2).transform((value) => value.toUpperCase())
});

export const orderIdSchema = z.object({
  id: z.string().trim().min(1, 'Order id wajib diisi').max(128)
});

export const adminUserSchema = z.object({
  active: z.boolean().optional(),
  role: z.enum(['USER', 'ADMIN']).optional(),
  botLimit: z.coerce.number().int().min(1).max(100).optional(),
  plan: z.enum(PLAN_IDS).optional(),
  allowedIps: allowedIpsSchema.optional(),
  ...proxyFields
});

export const proxyPoolEntrySchema = z.object({
  type: z.enum(['socks4', 'socks5']).default('socks5'),
  host: z.string().trim().min(1).max(253).regex(/^[A-Za-z0-9._:-]+$/, 'Host proxy tidak valid'),
  port: z.coerce.number().int().min(1).max(65535),
  username: z.string().trim().max(128).nullable().optional(),
  password: z.string().max(256).nullable().optional(),
  note: z.string().trim().max(120).nullable().optional(),
  enabled: z.boolean().optional()
});

export const proxyPoolUpdateSchema = proxyPoolEntrySchema.partial().extend({
  assignedUserId: z.string().trim().min(1).nullable().optional(),
  clearPassword: z.boolean().optional()
});

export const proxyPoolBulkSchema = z.object({
  entries: z.string().trim().min(1, 'Daftar proxy wajib diisi').max(20000),
  type: z.enum(['socks4', 'socks5']).default('socks5'),
  enabled: z.boolean().default(true)
});

export const workerRegisterSchema = z.object({
  id: z.string().trim().min(1).max(128).optional(),
  name: z.string().trim().min(2).max(80),
  host: z.string().trim().min(1).max(255),
  maxBots: z.coerce.number().int().min(1).max(500).default(10)
});

export const workerHeartbeatSchema = z.object({
  workerId: z.string().trim().min(1).optional(),
  status: z.enum(['ONLINE', 'BUSY', 'OFFLINE', 'DRAINING', 'ERROR']).optional(),
  cpuUsage: z.coerce.number().min(0).max(100).optional(),
  memoryUsage: z.coerce.number().min(0).max(100).optional(),
  activeBotCount: z.coerce.number().int().min(0).optional(),
  maxBotCount: z.coerce.number().int().min(1).max(500).optional(),
  host: z.string().trim().max(255).optional(),
  bots: z
    .array(
      z.object({
        botId: z.string().trim().min(1),
        status: z.string().trim().optional(),
        containerId: z.string().trim().nullable().optional(),
        detail: z.record(z.unknown()).optional()
      }).passthrough()
    )
    .optional()
});

export const workerStatusSchema = z.object({
  status: z.string().trim().min(1),
  containerId: z.string().trim().nullable().optional(),
  detail: z.record(z.unknown()).optional()
}).passthrough();

export const workerLogSchema = z.object({
  level: z.string().trim().max(20).default('INFO'),
  message: z.string().trim().min(1).max(4000),
  createdAt: z.string().optional()
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type BotInput = z.infer<typeof botSchema>;
