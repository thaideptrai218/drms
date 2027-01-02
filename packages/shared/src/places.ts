import { z } from 'zod';
import { normalizeName } from './normalize-name.ts';

/** A province or city with its wards. `near` is the former district, for telling equal names apart. */
export const provinceSchema = z.object({ name: z.string(), wards: z.array(z.object({ name: z.string(), near: z.string() })) });
export type Province = z.infer<typeof provinceSchema>;

/** Joins the parts of an address, leaving out what was typed already. */
export const fullAddress = (...parts: string[]) =>
  parts.reduce((all, part) => (!part || normalizeName(all).includes(normalizeName(part)) ? all : all ? `${all}, ${part}` : part), '');

/** The whole address in one line. KiotViet writes "Hòa Bình - Huyện Tân Lạc", people the other way round. */
export const wholeAddress = ({ address, ward, area }: { address: string; ward: string; area: string }) =>
  fullAddress(address, ward, ...area.split(/\s[-–]\s/).reverse());
