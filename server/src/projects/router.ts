import { Router, Request, Response } from 'express';
import * as projectService from './service';

const router = Router();

router.get('/', (req: Request, res: Response) => {
  res.json(projectService.scanProjects());
});

router.post('/clone', async (req: Request, res: Response) => {
  const result = await projectService.cloneRepo(req.body.url);
  if (!result.success) return res.status(400).json({ error: result.error });
  res.json(result);
});

export default router;
