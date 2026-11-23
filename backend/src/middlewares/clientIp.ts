import type { Request, Response, NextFunction } from 'express';
import { isIP } from 'node:net';

/**
 * El navegador nunca llama al backend directo: pasa por las rutas /api de Next,
 * así que req.ip es siempre la del servidor de Next y todos los usuarios
 * compartirían los límites de peticiones (p. ej. 5 registros cada 15 min en total).
 *
 * Next reenvía la IP de quien navega en x-client-ip (lib/backendProxy.ts). Esta
 * cabecera solo es confiable si nadie más puede hablarle al backend: actívalo
 * (CLIENT_IP_HEADER=true) únicamente cuando el backend no esté expuesto a internet,
 * como en deploy/server/docker-compose.yml.
 */
export function clientIpFromHeader(req: Request, _res: Response, next: NextFunction): void {
  const raw = req.get('x-client-ip')?.split(',')[0]?.trim();
  if (raw && isIP(raw)) {
    Object.defineProperty(req, 'ip', { value: raw, configurable: true, enumerable: true });
  }
  next();
}
