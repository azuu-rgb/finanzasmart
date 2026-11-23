import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../../../common/db/database.service';
import { ErrorNegocio } from '../../auth/application/errores';
import { Consejo } from '../domain/consejos';
import { consejosPorReglas } from '../domain/reglas';
import { ConsejosRepository } from '../infrastructure/consejos.repository';
import { GENERADOR_CONSEJOS, GeneradorConsejos } from '../infrastructure/gemini.cliente';

/** Tras un fallo de Gemini (p. ej. límite del nivel gratuito) no se vuelve a intentar para ese espacio durante 10 min. */
const ESPERA_TRAS_FALLO_MS = 10 * 60 * 1000;

export type RespuestaConsejos =
  | { disponible: false; mensaje: string }
  | { disponible: true; origen: 'IA' | 'REGLAS'; modelo: string | null; generadoEn: string; consejos: Consejo[]; aviso?: string };

export function fechaHoyMexico(ahora = new Date()): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(ahora);
  const v = Object.fromEntries(partes.map((parte) => [parte.type, parte.value]));
  return `${v.year}-${v.month}-${v.day}`;
}

@Injectable()
export class ConsejosService {
  private readonly log = new Logger('Consejos');
  private readonly fallas = new Map<string, number>();

  constructor(
    private readonly db: DatabaseService,
    private readonly repo: ConsejosRepository,
    @Inject(GENERADOR_CONSEJOS) private readonly ia: GeneradorConsejos,
  ) {}

  async consejos(usuarioId: string, espacioId: string): Promise<RespuestaConsejos> {
    const espacio = await this.repo.espacioAccesible(usuarioId, espacioId);
    if (!espacio) throw new ErrorNegocio(HttpStatus.NOT_FOUND, 'ESPACIO_NO_ENCONTRADO', 'No encontramos el espacio');

    const soloPropios = espacio.tipo === 'FAMILIAR' && !espacio.puedeVerTodos;
    const hoy = fechaHoyMexico();
    const datos = await this.repo.datos(espacio, hoy, soloPropios, usuarioId);
    if (datos.meses.every((mes) => mes.ingresos === 0 && mes.gastos === 0)) {
      return { disponible: false, mensaje: 'Registra tus ingresos y gastos para recibir consejos de ahorro.' };
    }

    const reglas = (aviso?: string): RespuestaConsejos => ({
      disponible: true, origen: 'REGLAS', modelo: null, generadoEn: new Date().toISOString(),
      consejos: consejosPorReglas(datos), ...(aviso ? { aviso } : {}),
    });
    if (!this.ia.disponible()) return reglas();

    const dueno = soloPropios ? usuarioId : null;
    const guardados = await this.repo.consejosDelDia(espacio.id, dueno, hoy);
    if (guardados) {
      return { disponible: true, origen: 'IA', modelo: guardados.modelo, generadoEn: guardados.generadoEn.toISOString(), consejos: guardados.consejos };
    }

    const clave = `${espacio.id}:${dueno ?? 'todos'}`;
    const ultimaFalla = this.fallas.get(clave);
    if (ultimaFalla && Date.now() - ultimaFalla < ESPERA_TRAS_FALLO_MS) {
      return reglas('Por ahora te mostramos consejos básicos; intenta más tarde para recibir consejos con IA.');
    }

    try {
      const consejos = await this.ia.generar(datos);
      await this.db.tx((db) => this.repo.guardarConsejos(db, { espacioId: espacio.id, usuarioId: dueno, fecha: hoy, modelo: this.ia.modelo, consejos }), usuarioId);
      this.fallas.delete(clave);
      return { disponible: true, origen: 'IA', modelo: this.ia.modelo, generadoEn: new Date().toISOString(), consejos };
    } catch (error) {
      this.fallas.set(clave, Date.now());
      this.log.warn(`No se pudieron generar consejos con IA: ${error instanceof Error ? error.message : String(error)}`);
      return reglas('No pudimos generar consejos con IA en este momento; te mostramos consejos básicos.');
    }
  }
}
