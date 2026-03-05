import { db } from '../db';

// FCM push notification service (stub — actual Firebase integration deferred)

export function registerDevice(deviceId: string, username: string, fcmToken: string): void {
  db.prepare(`
    INSERT INTO devices (device_id, username, fcm_token, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(device_id) DO UPDATE SET fcm_token = ?, username = ?, updated_at = ?
  `).run(deviceId, username, fcmToken, Date.now(), fcmToken, username, Date.now());
}

export function getDevicesForUser(username: string): { device_id: string; fcm_token: string }[] {
  return db.prepare('SELECT device_id, fcm_token FROM devices WHERE username = ?').all(username) as any[];
}

export async function sendPush(username: string, title: string, body: string): Promise<void> {
  const devices = getDevicesForUser(username);
  if (devices.length === 0) return;

  // TODO: Implement actual FCM HTTP v1 push
  // For now, just log
  console.log(`[FCM] Push to ${username}: ${title} - ${body} (${devices.length} devices)`);
}
