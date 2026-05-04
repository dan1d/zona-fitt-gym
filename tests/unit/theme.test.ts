import { describe, expect, it } from 'vitest';
import { zonaFittTheme } from '@/theme';

describe('zonaFittTheme', () => {
  it('usa la paleta Zona Fitt como color primario', () => {
    expect(zonaFittTheme.primaryColor).toBe('rojoZonaFitt');
  });

  it('tiene shade 5 como primario (rojo Zona Fitt puro)', () => {
    expect(zonaFittTheme.primaryShade).toBe(5);
  });

  it('expone la tupla de 10 shades en colors.rojoZonaFitt', () => {
    expect(zonaFittTheme.colors?.rojoZonaFitt).toHaveLength(10);
  });
});
