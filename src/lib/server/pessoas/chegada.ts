import { eq, min } from 'drizzle-orm';
import type { Database } from '../db';
import { eventRegistration, invite, personProfile, userAccount } from '../db/schema';
import { emblemasDaChegada } from '../emblemas/da-pessoa';
import { can, type Actor } from '../policy/policy';
import type { EmblemasDaChegada } from '$shared/emblemas';
import { regraDaFoto } from './consentimento';

/** Por quantos dias os primeiros passos aparecem. */
const DIAS_DE_CHEGADA = 30;

/** O que a pessoa já fez do que deixa o app pronto para ela. `null`: não se aplica a ela. */
export type Chegada = {
	resposta: boolean | null;
	foto: boolean | null;
	emblemas: EmblemasDaChegada;
};

/**
 * Os primeiros passos de quem criou o acesso há pouco, em qualquer papel; `null` para os demais.
 * Instalar o app e ativar os alertas são de cada aparelho: quem sabe deles é o navegador.
 */
export async function chegadaDaPessoa(
	banco: Database,
	actor: Actor,
	agora: Date,
	/** Tem um próximo encontro esperando a resposta dela. */
	podeResponder: boolean
): Promise<Chegada | null> {
	const { personId } = actor;
	const [conta] = await banco
		.select({ criadaEm: userAccount.createdAt, aceitouEm: min(invite.usedAt) })
		.from(userAccount)
		.leftJoin(invite, eq(invite.personId, userAccount.personId))
		.where(eq(userAccount.personId, personId))
		.groupBy(userAccount.id);
	if (!conta) return null;
	// O primeiro convite aceito: quem volta com outro já conhece o app. A conta sozinha não serve,
	// porque nasce com o cadastro, às vezes muito antes do acesso.
	const desde = conta.aceitouEm ?? conta.criadaEm;
	if (agora.getTime() - desde.getTime() > DIAS_DE_CHEGADA * 86_400_000) return null;

	const [[respondeu], foto, emblemas] = await Promise.all([
		banco
			.select({ id: eventRegistration.id })
			.from(eventRegistration)
			.where(eq(eventRegistration.personId, personId))
			.limit(1),
		can(actor, 'person.view', { personId }) ? temFoto(banco, personId, agora) : null,
		emblemasDaChegada(banco, actor)
	]);
	return { resposta: respondeu ? true : podeResponder ? false : null, foto, emblemas };
}

/** `null` para menor sem os consentimentos do responsável: o servidor recusaria a foto. */
async function temFoto(banco: Database, personId: string, agora: Date): Promise<boolean | null> {
	const [perfil] = await banco
		.select({ url: personProfile.photoUrl })
		.from(personProfile)
		.where(eq(personProfile.personId, personId))
		.limit(1);
	if (perfil?.url) return true;
	return (await regraDaFoto(banco, personId, agora)).erro ? null : false;
}
