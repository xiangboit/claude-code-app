import { Router, Request, Response } from 'express';
import * as authService from './service';

const router = Router();

router.post('/login', (req: Request, res: Response) => {
  const result = authService.login(req.body.username, req.body.password);
  if ('error' in result) return res.status(401).json(result);
  res.json(result);
});

router.post('/register', (req: Request, res: Response) => {
  const result = authService.register(req.body.username, req.body.password);
  if ('error' in result) return res.status(400).json(result);
  res.json(result);
});

router.get('/status', (req: Request, res: Response) => {
  const { hasUsers } = authService.getAuthStatus();
  const user = (req as any).username || null;
  res.json({ hasUsers, loggedIn: !!user, username: user });
});

router.post('/change-password', (req: Request, res: Response) => {
  const user = (req as any).username;
  if (!user) return res.status(401).json({ error: '未登录' });
  const result = authService.changePassword(user, req.body.oldPassword, req.body.newPassword);
  if (result.error) return res.status(400).json(result);
  res.json({ success: true });
});

export default router;
