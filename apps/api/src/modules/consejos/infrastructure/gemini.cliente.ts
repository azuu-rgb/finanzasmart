import { Inject, Injectable } from '@nestjs/common';
import { ENV } from '../../../common/db/database.service';
import { Env } from '../../../config/env';
import { Consejo, DatosFinancieros, validarConsejos } from '../domain/consejos';

export const GENERADOR_CONSEJOS = Symbol('GENERADOR_CONSEJOS');

/** Fuente de consejos con IA. En pruebas se reemplaza por un doble. */
export interface GeneradorConsejos {
  readonly modelo: string;
  disponible(): boolean;
  generar(datos: DatosFinancieros): Promise<Consejo[]>;
}

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIEMPO_LIMITE_MS = 20_000;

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

/** Cliente REST de Gemini (generateContent) sin dependencias: usa fetch de Node. */
@Injectable()
export class GeminiCliente implements GeneradorConsejos {
  readonly modelo: string;
  private readonly apiKey?: string;

  constructor(@Inject(ENV) env: Env) {
    this.apiKey = env.geminiApiKey;
    this.modelo = env.geminiModel;
  }

  disponible(): boolean {
    return Boolean(this.apiKey);
  }

  async generar(datos: DatosFinancieros): Promise<Consejo[]> {
    if (!this.apiKey) throw new Error('Falta GEMINI_API_KEY');
    const control = new AbortController();
    const temporizador = setTimeout(() => control.abort(), TIEMPO_LIMITE_MS);
    try {
      const r = await fetch(`${ENDPOINT}/${encodeURIComponent(this.modelo)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: INSTRUCCIONES }] },
          contents: [{ role: 'user', parts: [{ text: JSON.stringify(datos) }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.4, maxOutputTokens: 4096 },
        }),
        signal: control.signal,
      });
      // Nunca se registra la clave ni el cuerpo completo: solo el estado HTTP.
      if (!r.ok) throw new Error(`Gemini respondió HTTP ${r.status}`);
      return interpretarRespuestaGemini(await r.json());
    } finally {
      clearTimeout(temporizador);
    }
  }
}
