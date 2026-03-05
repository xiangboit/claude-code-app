import { Router, Request, Response } from 'express';
import * as messageService from './service';

const router = Router();

router.get('/:sessionId', (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
  res.json(messageService.getHistory(req.params.sessionId, page, limit));
});

export default router;
