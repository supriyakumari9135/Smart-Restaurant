import { z } from 'zod';

export const upsertWifiSchema = z.object({
  networkName: z.string().trim().min(1, 'Wi-Fi network name (SSID) is required').max(64),
  password: z.string().max(128).optional(),
  instructions: z.string().trim().max(300).optional(),
  isEnabled: z.boolean().default(true),
});
