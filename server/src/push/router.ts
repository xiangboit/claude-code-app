import { Router, Request, Response } from 'express';
import * as fcm from './fcm';

const router = Router();

router.post('/register', (req: Request, res: Response) => {
  const { token, deviceId } = req.body;
  if (!token || !deviceId) return res.status(400).json({ error: '缺少 token 或 deviceId' });
  fcm.registerDevice(deviceId, (req as any).username, token);
  res.json({ success: true });
});

export default router;
