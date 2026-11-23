import { Inject, Injectable } from '@nestjs/common';
import { ENV } from '../../../common/db/database.service';
import { Env } from '../../../config/env';
import { Consejo, DatosFinancieros, validarConsejos } from '../domain/consejos';

export const GENERADOR_CONSEJOS = Symbol('GENERADOR_CONSEJOS');

/** Fuente de consejos con IA. En pruebas se reemplaza por un doble. */
export interface GeneradorConsejos {
  readonly modelo: string;
  disponible(): boolean;
  /** Devuelve los consejos y el modelo que realmente los generó (el principal o el de respaldo). */
  generar(datos: DatosFinancieros): Promise<{ consejos: Consejo[]; modelo: string }>;
}

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
/** Tiempo máximo por intento y para todos los intentos juntos (la petición web espera la respuesta). */
const TIEMPO_POR_INTENTO_MS = 15_000;
const TIEMPO_TOTAL_MS = 35_000;
/** Estados en los que vale la pena reintentar: saturación (503), error interno (500) o cuota por minuto (429). */
const REINTENTABLES = new Set([429, 500, 503]);

export class ErrorGemini extends Error {
  constructor(message: string, readonly estado?: number) { super(message); }
}

const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

export const INSTRUCCIONES = [
  'Eres un asistente de finanzas personales para personas en México. Respondes siempre en español, con trato de "tú".',
  'Recibes un JSON con el resumen financiero de una persona o familia: ingresos y gastos de los últimos 3 meses (el último mes va incompleto), gasto por categoría, presupuestos del mes y metas de ahorro activas.',
  'Da de 3 a 5 consejos concretos y accionables para ahorrar dinero, basados SOLO en esos datos. Usa los montos reales y calcula el ahorro estimado al mes cuando se pueda.',
  'No inventes datos que no estén en el JSON. No recomiendes productos financieros, inversiones, créditos, bancos ni temas fiscales o legales. No juzgues; sé breve y amable.',
  'Si alcance es "SOLO_PROPIOS", los datos son solo de los gastos de esa persona dentro de su familia.',
  'Responde ÚNICAMENTE con JSON válido con esta forma exacta:',
  '{"consejos":[{"titulo":"máximo 80 caracteres","mensaje":"máximo 300 caracteres","categoria":"nombre de la categoría o null","ahorroMensualEstimado":123.45 o null}]}',
].join('\n');

/** Extrae y valida los consejos de una respuesta de generateContent. Lanza si viene bloqueada o vacía. */
export function interpretarRespuestaGemini(cuerpo: unknown): Consejo[] {
  const respuesta = (cuerpo ?? {}) as {
    promptFeedback?: { blockReason?: string };
    candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
  };
  if (respuesta.promptFeedback?.blockReason) throw new Error(`Gemini bloqueó la petición (${respuesta.promptFeedback.blockReason})`);
  const candidato = respuesta.candidates?.[0];
  if (!candidato) throw new Error('Gemini no devolvió candidatos');
  if (candidato.finishReason && candidato.finishReason !== 'STOP') throw new Error(`Gemini terminó con ${candidato.finishReason}`);
  const texto = (candidato.content?.parts ?? []).map((parte) => parte.text ?? '').join('').trim()
    .replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let json: unknown;
  try { json = JSON.parse(texto); } catch { throw new Error('Gemini no devolvió JSON válido'); }
  const consejos = validarConsejos(json);
  if (consejos.length === 0) throw new Error('Gemini no devolvió consejos válidos');
  return consejos;
}

/**
 * Cliente REST de Gemini (generateContent) sin dependencias: usa fetch de Node.
 * Si el modelo principal está saturado, reintenta una vez y luego prueba el modelo de respaldo.
 */
@Injectable()
export class GeminiCliente implements GeneradorConsejos {
  readonly modelo: string;
  private readonly respaldo?: string;
  private readonly apiKey?: string;
  /** Inyectable para pruebas (sin esperas reales). */
  pausa: (ms: number) => Promise<unknown> = esperar;

  constructor(@Inject(ENV) env: Env) {
    this.apiKey = env.geminiApiKey;
    this.modelo = env.geminiModel;
    this.respaldo = env.geminiModelRespaldo && env.geminiModelRespaldo !== env.geminiModel ? env.geminiModelRespaldo : undefined;
  }

  disponible(): boolean {
    return Boolean(this.apiKey);
  }

  async generar(datos: DatosFinancieros): Promise<{ consejos: Consejo[]; modelo: string }> {
    if (!this.apiKey) throw new Error('Falta GEMINI_API_KEY');
    const limite = Date.now() + TIEMPO_TOTAL_MS;
    const intentos = [this.modelo, this.modelo, ...(this.respaldo ? [this.respaldo] : [])];
    let ultimo: unknown;
    for (const [indice, modelo] of intentos.entries()) {
      const restante = limite - Date.now();
      if (restante <= 1_000) break;
      try {
        return { consejos: await this.llamar(modelo, datos, Math.min(TIEMPO_POR_INTENTO_MS, restante)), modelo };
      } catch (error) {
        ultimo = error;
        const estado = error instanceof ErrorGemini ? error.estado : undefined;
        // 400/401/403/404 no se arreglan reintentando; un tiempo agotado tampoco cabe en el límite.
        if (estado === undefined || !REINTENTABLES.has(estado)) throw error;
        if (indice === 0) await this.pausa(1_000);
      }
    }
    throw ultimo instanceof Error ? ultimo : new Error('Gemini no respondió a tiempo');
  }

  private async llamar(modelo: string, datos: DatosFinancieros, tiempo: number): Promise<Consejo[]> {
    const control = new AbortController();
    const temporizador = setTimeout(() => control.abort(), tiempo);
    try {
      const r = await fetch(`${ENDPOINT}/${encodeURIComponent(modelo)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey as string },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
          contents: [{ role: 'user', parts: [{ text: JSON.stringify(datos) }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.4, maxOutputTokens: 4096 },
        }),
        signal: control.signal,
      });
      // Nunca se registra la clave ni el cuerpo completo: solo el modelo y el estado HTTP.
      if (!r.ok) throw new ErrorGemini(`Gemini (${modelo}) respondió HTTP ${r.status}`, r.status);
      return interpretarRespuestaGemini(await r.json());
    } finally {
      clearTimeout(temporizador);
    }
  }
}
