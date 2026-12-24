/** Pessoas e encontros de um cenário, guardados por uma chave curta: `id.lider`, `ev.pg`. */
import { eq } from 'drizzle-orm';
import { event, groupMember, person, personProfile } from '../../../src/lib/server/db/schema';
import type { BancoDeTeste } from './banco';
import { criarPessoaComPapel } from './financeiro';

/** Horário de Brasília: `em('2026-12-26', '19:30')`. */
export const em = (dia: string, hora = '19:30') => new Date(`${dia}T${hora}:00-03:00`);

type DadosDaPessoa = {
	escopo?: 'global' | 'self' | { grupo: string };
	nascimento?: string;
	estagio?: string;
	grupo?: string;
};
type DadosDoEncontro = Partial<typeof event.$inferInsert> & {
	title: string;
	eventTypeId: string;
	startsAt: Date;
};

export function cenario(ctx: () => BancoDeTeste) {
	const id: Record<string, string> = {};
	const ev: Record<string, string> = {};

	async function criarEvento(chave: string, dados: DadosDoEncontro): Promise<string> {
		const { db, teamId } = ctx();
		const [criado] = await db
			.insert(event)
			.values({ teamId, ...dados })
			.returning({ id: event.id });
		ev[chave] = criado!.id;
		return criado!.id;
	}

	async function pessoa(chave: string, nome: string, papel: string, dados: DadosDaPessoa = {}) {
		const { db } = ctx();
		const criada = await criarPessoaComPapel(
			ctx(),
			nome,
			`${chave}@eagles.test`,
			papel,
			dados.escopo ?? 'self'
		);
		id[chave] = criada.id;
		if (dados.nascimento) {
			await db.update(person).set({ birthDate: dados.nascimento }).where(eq(person.id, criada.id));
		}
		await db
			.insert(personProfile)
			.values({ personId: criada.id, status: dados.estagio ?? 'membro' });
		if (dados.grupo) {
			await db
				.insert(groupMember)
				.values({ groupId: dados.grupo, personId: criada.id, joinedAt: em('2026-01-01') });
		}
	}

	return { id, ev, criarEvento, pessoa };
}
