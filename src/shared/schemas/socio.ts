import { z } from 'zod';

/**
 * Schema único para validar un Socio. Lo usan:
 *  - el form del renderer (via zodResolver de @mantine/form)
 *  - el service del main (re-validación antes de SQL)
 *
 * Argentinian DNI: 7-9 dígitos. Aceptamos puntos como separador (los quitamos).
 * Email/fechaNacimiento opcionales — string vacío se normaliza a null para que
 * SQLite reciba NULL y no una cadena vacía que confunde queries.
 */

const trimmedNonEmpty = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => s.length > 0, { message: 'Requerido' });

const dniSchema = z
  .string()
  .transform((s) => s.replace(/\./g, ''))
  .refine((s) => /^\d{7,9}$/.test(s), {
    message: 'DNI debe tener entre 7 y 9 dígitos',
  });

const emailOptional = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((s) => (s ?? '').trim())
  .transform((s) => (s === '' ? null : s))
  .pipe(z.union([z.string().email('Email inválido'), z.null()]));

/** ISO date (YYYY-MM-DD). Valida que sea una fecha real (no 1990-02-30). */
const fechaOptional = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((s) => (s ?? '').trim())
  .transform((s) => (s === '' ? null : s))
  .pipe(
    z.union([
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD')
        .refine(
          (s) => {
            const d = new Date(`${s}T00:00:00Z`);
            return !isNaN(d.getTime()) && s === d.toISOString().slice(0, 10);
          },
          { message: 'Fecha inválida' },
        ),
      z.null(),
    ]),
  );

const nullableTrimmed = z
  .string()
  .nullish()
  .transform((s) => {
    const t = (s ?? '').trim();
    return t === '' ? null : t;
  });

export const socioSchema = z.object({
  nombre: trimmedNonEmpty,
  apellido: trimmedNonEmpty,
  dni: dniSchema,
  telefono: nullableTrimmed,
  email: emailOptional,
  fechaNacimiento: fechaOptional,
  observaciones: nullableTrimmed,
});

export type SocioInput = z.infer<typeof socioSchema>;
