import { z } from 'zod';

/**
 * Variáveis de ambiente, validadas na subida.
 *
 * O app falha alto e cedo se faltar algo, em vez de descobrir a ausência no
 * meio de uma requisição. Segredos nunca entram no repositório — ver
 * `.env.example` para a lista completa.
 */
/** O compose manda `VAR=` (vazio) quando a variável não foi preenchida: conta como ausente. */
const opcional = <T extends z.ZodTypeAny>(tipo: T) =>
	z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), tipo.optional());

const schema = z.object({
	NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

	DATABASE_URL: z.string().url(),

	/** Origem pública, usada em links de convite. Ex.: https://app.eagles.com.br */
	PUBLIC_ORIGIN: z.string().url(),

	/** Dias de validade da sessão. 30 é conforto no celular (ADR 0004). */
	SESSION_TTL_DAYS: z.coerce.number().int().positive().max(90).default(30),

	/** Dias de validade de um convite. */
	INVITE_TTL_DAYS: z.coerce.number().int().positive().max(60).default(7),

	/** Tentativas de senha antes do bloqueio progressivo. */
	MAX_LOGIN_ATTEMPTS: z.coerce.number().int().positive().default(5),

	/**
	 * Serviço de mídias (convite com arte, imagens dos anexos e "Momentos").
	 * Opcional: sem as três primeiras, essas funções respondem que não estão
	 * configuradas. Chave e segredo: `openssl rand -hex 32`.
	 */
	MIDIAS_URL: opcional(z.string().url()),
	MIDIAS_CHAVE: opcional(z.string().min(32)),
	MIDIAS_LINK_SEGREDO: opcional(z.string().min(32)),
	MIDIAS_VIDEO_MAX_MB: opcional(z.coerce.number().int().positive()),
	/** O mesmo valor do serviço (ele recusa vídeo mais longo). */
	MIDIAS_VIDEO_MAX_SEGUNDOS: opcional(z.coerce.number().int().positive()),
	/** Espaço total para fotos e vídeos, em GB (aceita fração: 0.5). */
	MIDIAS_COTA_GB: opcional(z.coerce.number().positive())
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function env(): Env {
	if (cached) return cached;

	const parsed = schema.safeParse(process.env);
	if (!parsed.success) {
		const faltando = parsed.error.issues
			.map((i) => `  - ${i.path.join('.')}: ${i.message}`)
			.join('\n');
		throw new Error(
			`Configuração de ambiente inválida. Corrija o .env:\n${faltando}\n\n` +
				`Use .env.example como referência.`
		);
	}

	cached = parsed.data;
	return cached;
}

/** Apenas para testes: descarta o cache entre suítes. */
export function resetEnvCache(): void {
	cached = null;
}
