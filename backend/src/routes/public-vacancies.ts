import { Router, Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { config } from '../config';
import { logger } from '../utils/logger';

/**
 * Vacante pública: la página /apply/{id} que la empresa comparte con "Copiar enlace".
 * Sin sesión, así que solo responde vacantes activas y solo con datos que ya se publican
 * en el portal del candidato (nada del equipo de la empresa ni de los postulantes).
 */
const router = Router();
const supabaseAdmin = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const PUBLIC_COLUMNS =
  'id, title, description, location, modality, salary_min, salary_max, experience_years_min, skills, deadline, company:companies!inner(name)';

router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  if (!z.string().uuid().safeParse(req.params.id).success) {
    res.status(404).json({ error: 'Vacante no encontrada' });
    return;
  }
  try {
    const { data, error } = await supabaseAdmin
      .from('vacancies')
      .select(PUBLIC_COLUMNS)
      .eq('id', req.params.id)
      .eq('status', 'active')
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      res.status(404).json({ error: 'Esta vacante ya no está disponible' });
      return;
    }
    res.json({ vacancy: data });
  } catch (err) {
    logger.error('Error consultando vacante pública', { error: String(err) });
    res.status(500).json({ error: 'Error interno' });
  }
});

export default router;
