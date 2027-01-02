import { provinceSchema } from '@drms/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { EVERYONE } from '../auth/access-control.ts';
import { listProvinces } from '../places/vietnam-places.ts';

/** Names to choose from when an address is written. */
export const placeRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get('/places', { config: { access: EVERYONE }, schema: { response: { 200: provinceSchema.array() } } }, async () => listProvinces());
};
