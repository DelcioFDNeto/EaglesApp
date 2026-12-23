import { and, eq, ne, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../db';
import { person, userAccount } from '../db/schema';
import { formatarTelefone, normalizarTelefone, telefoneValido } from '$shared/telefone';

/**
 * Contato de login (e-mail e/ou telefone) usado no cadastro e no convite.
 *
 * O telefone é gravado normalizado (ver `$shared/telefone`), que é a mesma
 * forma que o login procura. Campo vazio vira `null`.
 */
export const contatoSchema = z.object({
	email: z
		.union([z.string().trim().toLowerCase().email('Informe um e-mail válido.'), z.literal('')])
		.optional()
		.transform((v) => v || null),
	telefone: z
		.string()
		.trim()
		.optional()
		.refine((v) => !v || telefoneValido(v), 'Informe o telefone com DDD, ex.: (91) 99999-0001.')
		.transform((v) => (v ? normalizarTelefone(v) : null))
});

export type Contato = z.infer<typeof contatoSchema>;

export type ContatoDeLogin = { tipo: 'email' | 'telefone'; valor: string };

/** O e-mail ou o telefone que a pessoa digitou, como a conta guarda; `null` se não é nenhum. */
export function lerContatoDeLogin(digitado: unknown): ContatoDeLogin | null {
	if (typeof digitado !== 'string') return null;
	const lido = contatoSchema.safeParse(
		digitado.includes('@') ? { email: digitado } : { telefone: digitado }
	).data;
	if (lido?.email) return { tipo: 'email', valor: lido.email };
	return lido?.telefone ? { tipo: 'telefone', valor: lido.telefone } : null;
}

/** Com o que a pessoa entra, para mostrar a ela mesma. */
export function contatoParaEntrar(
	conta: { email: string | null; telefone: string | null } | undefined
): ContatoDeLogin | null {
	if (conta?.telefone) return { tipo: 'telefone', valor: formatarTelefone(conta.telefone) };
	return conta?.email ? { tipo: 'email', valor: conta.email } : null;
}

export type ContatoEmUso = {
	campo: 'email' | 'telefone';
	personId: string;
	teamId: string;
	nome: string;
	removida: boolean;
};

/**
 * Busca se o e-mail ou telefone já é o login de OUTRA pessoa, indicando
 * também se o cadastro dela está em "Pessoas removidas".
 */
export async function buscarContatoEmUso(
	db: Database,
	contato: { email: string | null; telefone: string | null },
	excetoPersonId?: string
): Promise<ContatoEmUso | null> {
	const condicoes: SQL[] = [];
	if (contato.email) condicoes.push(sql`lower(${userAccount.email}) = ${contato.email}`);
	if (contato.telefone) condicoes.push(eq(userAccount.phone, contato.telefone));
	if (condicoes.length === 0) return null;

	const [conta] = await db
		.select({
			email: userAccount.email,
			telefone: userAccount.phone,
			personId: person.id,
			teamId: person.teamId,
			nome: person.fullName,
			deletedAt: person.deletedAt
		})
		.from(userAccount)
		.innerJoin(person, eq(person.id, userAccount.personId))
		.where(
			and(or(...condicoes), excetoPersonId ? ne(userAccount.personId, excetoPersonId) : undefined)
		)
		.limit(1);

	if (!conta) return null;
	const campo: 'email' | 'telefone' =
		contato.email && conta.email?.toLowerCase() === contato.email ? 'email' : 'telefone';
	return {
		campo,
		personId: conta.personId,
		teamId: conta.teamId,
		nome: conta.nome,
		removida: conta.deletedAt !== null
	};
}

/**
 * O e-mail ou o telefone já é o login de OUTRA pessoa?
 *
 * Login duplicado faria a mesma credencial abrir duas contas — o banco também
 * barra (índices únicos), mas aqui a resposta vira uma mensagem que a pessoa
 * entende em vez de um erro 500.
 */
export async function contatoEmUso(
	db: Database,
	contato: { email: string | null; telefone: string | null },
	excetoPersonId?: string
): Promise<'email' | 'telefone' | null> {
	const uso = await buscarContatoEmUso(db, contato, excetoPersonId);
	return uso ? uso.campo : null;
}

export const MENSAGEM_CONTATO_EM_USO = {
	email: 'Este e-mail já é o acesso de outra pessoa do cadastro.',
	telefone: 'Este telefone já é o acesso de outra pessoa do cadastro.'
} as const;

export function mensagemContatoEmUso(uso: ContatoEmUso, teamIdAtor?: string): string {
	if (uso.removida && (!teamIdAtor || uso.teamId === teamIdAtor)) {
		return uso.campo === 'email'
			? `Este e-mail pertence ao cadastro removido de ${uso.nome}. Restaure-o em Administração → Contas em vez de criar outro.`
			: `Este telefone pertence ao cadastro removido de ${uso.nome}. Restaure-o em Administração → Contas em vez de criar outro.`;
	}
	return MENSAGEM_CONTATO_EM_USO[uso.campo];
}
