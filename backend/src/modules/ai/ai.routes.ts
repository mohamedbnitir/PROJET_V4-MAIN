import { Router } from 'express';
import axios from 'axios';
import multer from 'multer';
import env from '../../config/env';
import { authenticate } from '../../middlewares/authenticate';
import { authorize } from '../../middlewares/authorize';
import { ApiResponse } from '../../shared/ApiResponse';
import { UserRole } from '../../shared/enums';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

router.use(authenticate);
router.use(authorize(UserRole.ADMIN, UserRole.CADRE, UserRole.INSPECTEUR, UserRole.RH, UserRole.COMPTABLE));

const forwardJson = async (path: string, payload: unknown) => {
  const response = await axios.post(`${env.AI_SERVICE_URL}/ai/${path}`, payload, {
    headers: {
      'X-API-Key': env.AI_SERVICE_API_KEY,
      'Content-Type': 'application/json',
    },
    timeout: 120_000,
  });
  return response.data;
};

router.post('/classify', async (req, res): Promise<void> => {
  res.status(200).json(await forwardJson('classify', req.body));
});

router.post('/extract', async (req, res): Promise<void> => {
  res.status(200).json(await forwardJson('extract', req.body));
});

router.post('/summarize', async (req, res): Promise<void> => {
  res.status(200).json(await forwardJson('summarize', req.body));
});

router.post('/search', async (req, res): Promise<void> => {
  res.status(200).json(await forwardJson('search', req.body));
});

router.post('/anomaly', async (req, res): Promise<void> => {
  res.status(200).json(await forwardJson('anomaly', req.body));
});

router.post('/ocr', upload.single('file'), async (req, res): Promise<void> => {
  if (!req.file) {
    ApiResponse.error(res, 'Fichier requis', 400);
    return;
  }

  const form = new FormData();
  form.append('file', new Blob([req.file.buffer], { type: req.file.mimetype }), req.file.originalname);

  const response = await fetch(`${env.AI_SERVICE_URL}/ai/ocr`, {
    method: 'POST',
    headers: { 'X-API-Key': env.AI_SERVICE_API_KEY },
    body: form,
  });

  const data = await response.json();
  res.status(response.status).json(data);
});

export default router;
