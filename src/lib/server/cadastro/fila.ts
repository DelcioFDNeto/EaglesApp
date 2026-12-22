import { and, count, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import type { Database } from '../db';
import {
	cadastroRecebido,
	consent,
	fileAsset,
	outsideEdition,
	person,
	personAttribute,
	personProfile,
	personRole,
	role,
	userAccount
} from '../db/schema';
import { naoEhMaster } from '../lideranca/regras';
import { pesoParaDecimos } from '../draft/atributos';
import { notificarPessoa } from '../notificacoes/motor';
import type { RespostasFicha } from './ficha';

/**
 * A fila de cadastros recebidos pelo link: quem pode já existir, e o que a
 * aprovação grava.
 */

export type LinhaRecebida = typeof cadastroRecebido.$inferSelect;

/** "José  da SILVA" → "jose da silva": para achar a mesma pessoa escrita de outro jeito. */
export function nomeComparavel(nome: string): string {
	return nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export type PossivelDuplicado = {
	id: string;
	nome: string;
	motivo: 'telefone' | 'email' | 'nome';
	/** Cadastro está em "Pessoas removidas" (pode ser restaurado em vez de duplicado). */
	removida: boolean;
};

/**
 * Quem já está no cadastro (inclusive em "Pessoas removidas", exceto anonimizados), com os
 * contatos que servem para reconhecer a mesma pessoa. O nome escrito de outro jeito (acento,
 * maiúscula) só se compara em memória; a equipe inteira cabe folgado nisso (uma comunidade,
 * não um censo).
 */
export async function pessoasDoCadastro(banco: Database, teamId: string) {
	return banco
		.select({
			id: person.id,
			nome: person.fullName,
			deletedAt: person.deletedAt,
			telefone: personProfile.phone,
			whatsapp: personProfile.whatsapp,
			email: personProfile.email,
			loginTelefone: userAccount.phone,
			loginEmail: userAccount.email
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(userAccount, eq(userAccount.personId, person.id))
		.where(and(eq(person.teamId, teamId), isNull(person.anonymizedAt), naoEhMaster(person.id)));
}

/**
 * Quem pode ser a mesma pessoa: mesmo telefone, mesmo e-mail (login ou contato) ou o mesmo
 * nome escrito de outro jeito.
 */
export function semelhantes(
	pessoas: Awaited<ReturnType<typeof pessoasDoCadastro>>,
	ficha: { nome: string; email: string | null; telefone: string | null }
): PossivelDuplicado[] {
	const alvo = nomeComparavel(ficha.nome);
	const emailAlvo = ficha.email?.toLowerCase() ?? null;
	const vistos = new Map<string, PossivelDuplicado>();
	for (const c of pessoas) {
		let motivo: PossivelDuplicado['motivo'] | null = null;
		if (ficha.telefone && [c.telefone, c.whatsapp, c.loginTelefone].includes(ficha.telefone)) {
			motivo = 'telefone';
		} else if (emailAlvo && [c.email, c.loginEmail].some((e) => e?.toLowerCase() === emailAlvo)) {
			motivo = 'email';
		} else if (alvo && nomeComparavel(c.nome) === alvo) {
			motivo = 'nome';
		}
		if (motivo && !vistos.has(c.id)) {
			vistos.set(c.id, { id: c.id, nome: c.nome, motivo, removida: c.deletedAt !== null });
		}
	}
	const ordem = { telefone: 0, email: 1, nome: 2 };
	return [...vistos.values()]
		.sort((a, b) => ordem[a.motivo] - ordem[b.motivo] || Number(a.removida) - Number(b.removida))
		.slice(0, 5);
}

export async function possiveisDuplicados(
	banco: Database,
	teamId: string,
	ficha: { nome: string; email: string | null; telefone: string | null }
): Promise<PossivelDuplicado[]> {
	return semelhantes(await pessoasDoCadastro(banco, teamId), ficha);
}

export type RemovidaSemelhante = {
	id: string;
	nome: string;
	motivo: 'telefone' | 'email' | 'nome';
	temConta: boolean;
};

/**
 * Busca pessoas em "Pessoas removidas" (não anonimizadas) que batem por
 * telefone, e-mail (login ou perfil) ou nome normalizado — usado no cadastro
 * manual para oferecer "Restaurar" antes de criar um duplicado.
 */
export async function buscarRemovidasSemelhantes(
	banco: Database,
	teamId: string,
	dados: { nome: string; email: string | null; telefone: string | null }
): Promise<RemovidaSemelhante[]> {
	const candidatas = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			contaId: userAccount.id,
			telefone: personProfile.phone,
			whatsapp: personProfile.whatsapp,
			email: personProfile.email,
			loginTelefone: userAccount.phone,
			loginEmail: userAccount.email
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(userAccount, eq(userAccount.personId, person.id))
		.where(
			and(
				eq(person.teamId, teamId),
				isNotNull(person.deletedAt),
				isNull(person.anonymizedAt),
				naoEhMaster(person.id)
			)
		);

	const alvo = nomeComparavel(dados.nome);
	const emailAlvo = dados.email?.toLowerCase() ?? null;
	const vistos = new Map<string, RemovidaSemelhante>();
	for (const c of candidatas) {
		let motivo: RemovidaSemelhante['motivo'] | null = null;
		if (dados.telefone && [c.telefone, c.whatsapp, c.loginTelefone].includes(dados.telefone)) {
			motivo = 'telefone';
		} else if (emailAlvo && [c.email, c.loginEmail].some((e) => e?.toLowerCase() === emailAlvo)) {
			motivo = 'email';
		} else if (alvo && nomeComparavel(c.nome) === alvo) {
			motivo = 'nome';
		}
		if (motivo && !vistos.has(c.id)) {
			vistos.set(c.id, { id: c.id, nome: c.nome, motivo, temConta: c.contaId !== null });
		}
	}
	const ordem = { telefone: 0, email: 1, nome: 2 };
	return [...vistos.values()].sort((a, b) => ordem[a.motivo] - ordem[b.motivo]).slice(0, 3);
}

/** Colunas do perfil que a ficha preenche. */
function camposDoPerfil(r: RespostasFicha) {
	return {
		cep: r.cep,
		bairro: r.bairro,
		cidade: r.cidade,
		uf: r.uf,
		apelido: r.apelido,
		comoConheceu: r.comoConheceu,
		convidadoPor: r.convidadoPor,
		diasDisponiveis: r.dias.length ? r.dias : null,
		turnosDisponiveis: r.turnos.length ? r.turnos : null,
		temConducao: r.temConducao,
		podeDarCarona: r.podeDarCarona,
		talentos: r.talentos.length ? r.talentos : null,
		responsavelNome: r.responsavel?.nome ?? null,
		responsavelTelefone: r.responsavel?.telefone ?? null
	};
}

const vazio = (v: unknown) => v === null || v === undefined || (Array.isArray(v) && v.length === 0);

/**
 * Grava o que a ficha trouxe numa pessoa que acabou de ser criada ou que já
 * existia. Numa pessoa existente, só preenche o que estiver em branco: a
 * ficha completa o cadastro, não reescreve o que a liderança já anotou. A
 * autoavaliação é a exceção: é sempre a mais recente da própria pessoa.
 */
export async function gravarFicha(
	tx: Database,
	args: {
		teamId: string;
		personId: string;
		porPersonId: string;
		recebido: Pick<
			LinhaRecebida,
			'email' | 'telefone' | 'nascimento' | 'aceiteEm' | 'menor' | 'fotoBase64' | 'fotoMime'
		>;
		respostas: RespostasFicha;
		pessoaNova: boolean;
	}
): Promise<string[]> {
	const preenchidos: string[] = [];
	const { personId, respostas: r, recebido } = args;
	const agora = new Date();

	// --- pessoa e perfil ---
	const [p] = await tx
		.select({ birthDate: person.birthDate })
		.from(person)
		.where(eq(person.id, personId))
		.limit(1);
	if (p && !p.birthDate && recebido.nascimento) {
		await tx
			.update(person)
			.set({ birthDate: recebido.nascimento, updatedAt: agora })
			.where(eq(person.id, personId));
		preenchidos.push('nascimento');
	}

	const [perfil] = await tx
		.select()
		.from(personProfile)
		.where(eq(personProfile.personId, personId))
		.limit(1);

	// Foto do link (maior de idade): vira a foto de perfil só se a pessoa não
	// tiver uma (C-09). O arquivo é da pessoa e enviado por quem aprovou.
	let fotoUrl: string | null = null;
	if (!recebido.menor && recebido.fotoBase64 && recebido.fotoMime && vazio(perfil?.photoUrl)) {
		const [arquivo] = await tx
			.insert(fileAsset)
			.values({
				teamId: args.teamId,
				scope: 'perfil_foto',
				ownerPersonId: personId,
				filename: `foto-do-cadastro.${recebido.fotoMime === 'image/webp' ? 'webp' : 'jpg'}`,
				mimeType: recebido.fotoMime,
				sizeBytes: Buffer.from(recebido.fotoBase64, 'base64').length,
				dataBase64: recebido.fotoBase64,
				uploadedByPersonId: args.porPersonId
			})
			.returning({ id: fileAsset.id });
		fotoUrl = `/api/arquivos/${arquivo!.id}`;
	}

	const desejado: Record<string, unknown> = {
		...camposDoPerfil(r),
		phone: recebido.telefone,
		whatsapp: recebido.telefone,
		email: recebido.email,
		birthDate: recebido.nascimento,
		photoUrl: fotoUrl
	};
	const mudancas: Record<string, unknown> = {};
	for (const [campo, valor] of Object.entries(desejado)) {
		if (vazio(valor)) continue;
		const atual = perfil?.[campo as keyof typeof perfil];
		if (args.pessoaNova || vazio(atual)) {
			if (JSON.stringify(atual ?? null) !== JSON.stringify(valor)) {
				mudancas[campo] = valor;
				preenchidos.push(campo);
			}
		}
	}

	// Entrada na equipe (ano / edição do Outside / ainda sem Outside): grava em conjunto
	// para não misturar metade da ficha nova com o que a liderança já tinha anotado.
	const fichaTemEntrada =
		r.entradaOutsideId != null || r.entradaAno != null || r.aindaSemOutside === true;
	const perfilJaTemEntrada = Boolean(
		perfil &&
		(perfil.entradaOutsideId !== null ||
			perfil.entradaAno !== null ||
			perfil.aindaSemOutside !== null)
	);
	if (fichaTemEntrada && (args.pessoaNova || !perfilJaTemEntrada)) {
		let outsideId = r.entradaOutsideId ?? null;
		let entradaAno = r.entradaAno ?? null;
		if (outsideId) {
			const [edicao] = await tx
				.select({ id: outsideEdition.id, year: outsideEdition.year })
				.from(outsideEdition)
				.where(and(eq(outsideEdition.id, outsideId), eq(outsideEdition.teamId, args.teamId)))
				.limit(1);
			if (edicao) {
				entradaAno = edicao.year;
			} else {
				// Se a edição foi excluída enquanto a ficha estava na fila, preserva o ano.
				outsideId = null;
			}
		}
		mudancas.entradaAno = entradaAno;
		mudancas.entradaOutsideId = outsideId;
		mudancas.aindaSemOutside = outsideId ? false : (r.aindaSemOutside ?? false);
		preenchidos.push('entradaEquipe');
	}
	if (Object.keys(mudancas).length > 0) {
		if (perfil) {
			await tx
				.update(personProfile)
				.set({ ...mudancas, updatedAt: agora })
				.where(eq(personProfile.id, perfil.id));
		} else {
			await tx.insert(personProfile).values({ personId, ...mudancas });
		}
	}

	// --- conta de login, se a pessoa existente ainda não tem e o contato está livre ---
	if (!args.pessoaNova && !recebido.menor && (recebido.email || recebido.telefone)) {
		const [conta] = await tx
			.select({ id: userAccount.id })
			.from(userAccount)
			.where(eq(userAccount.personId, personId))
			.limit(1);
		if (!conta) {
			const ocupado = await tx
				.select({ id: userAccount.id })
				.from(userAccount)
				.where(
					and(
						ne(userAccount.personId, personId),
						or(
							recebido.telefone ? eq(userAccount.phone, recebido.telefone) : sql`false`,
							recebido.email ? sql`lower(${userAccount.email}) = ${recebido.email}` : sql`false`
						)
					)
				)
				.limit(1);
			if (ocupado.length === 0) {
				await tx
					.insert(userAccount)
					.values({ personId, email: recebido.email, phone: recebido.telefone });
				preenchidos.push('acesso');
			}
		}
	}

	// --- Draft: dados complementares e autoavaliação ---
	const d = r.draft;
	if (d) {
		const a = d.autoavaliacao;
		const temAuto = [a.fisico, a.biblico, a.mental, a.coordenacaoMotora].some((n) => n !== null);
		const complementares = {
			heightCm: d.alturaCm,
			weightTenthsKg: pesoParaDecimos(d.pesoKg),
			dominantSide: d.lateralidade,
			shirtSize: d.tamanhoCamiseta,
			strengths: d.pontosFortes
		};
		const [atual] = await tx
			.select()
			.from(personAttribute)
			.where(eq(personAttribute.personId, personId))
			.limit(1);

		const valores: Record<string, unknown> = {};
		for (const [campo, valor] of Object.entries(complementares)) {
			if (valor === null) continue;
			if (!atual || atual[campo as keyof typeof atual] === null) valores[campo] = valor;
		}
		if (temAuto) {
			Object.assign(valores, {
				selfPhysical: a.fisico,
				selfBiblical: a.biblico,
				selfMental: a.mental,
				selfMotor: a.coordenacaoMotora,
				selfAssessedAt: agora
			});
		}
		if (Object.keys(valores).length > 0) {
			if (atual) {
				await tx
					.update(personAttribute)
					.set({ ...valores, updatedAt: agora })
					.where(eq(personAttribute.id, atual.id));
			} else {
				await tx.insert(personAttribute).values({ personId, ...valores });
			}
			preenchidos.push(temAuto ? 'autoavaliacao' : 'draft');
		}
	}

	// --- aceite do titular (maior de idade) ---
	if (!recebido.menor && recebido.aceiteEm) {
		await tx.insert(consent).values({
			teamId: args.teamId,
			personId,
			kind: 'dados_cadastrais',
			action: 'concedido',
			grantedBy: 'titular',
			notes: 'Aceite no link de cadastro.',
			collectedByPersonId: args.porPersonId,
			occurredAt: recebido.aceiteEm
		});
		// O aceite do link também cobre a foto, quando a ficha trouxe uma.
		if (recebido.fotoBase64) {
			await tx.insert(consent).values({
				teamId: args.teamId,
				personId,
				kind: 'foto',
				action: 'concedido',
				grantedBy: 'titular',
				notes: 'Aceite no link de cadastro.',
				collectedByPersonId: args.porPersonId,
				occurredAt: recebido.aceiteEm
			});
		}
	}

	return preenchidos;
}

/**
 * Fecha a ficha na fila, apagando os dados pessoais dela (minimização):
 * aprovada, eles já estão na ficha da pessoa; descartada, não há por que
 * guardá-los. Fica o nome, a decisão e quem decidiu.
 */
export async function fecharRecebido(
	tx: Database,
	id: string,
	decisao: {
		status: 'aprovado' | 'descartado';
		porPersonId: string;
		personId?: string | null;
		motivo?: string | null;
	}
) {
	await tx
		.update(cadastroRecebido)
		.set({
			status: decisao.status,
			decididoEm: new Date(),
			decididoPorPersonId: decisao.porPersonId,
			personId: decisao.personId ?? null,
			motivoDescarte: decisao.motivo ?? null,
			nascimento: null,
			email: null,
			telefone: null,
			respostas: null,
			fotoBase64: null,
			fotoMime: null
		})
		.where(eq(cadastroRecebido.id, id));
}

/** Fichas da equipe que esperam revisão. */
export async function contarFichasPendentes(banco: Database, teamId: string): Promise<number> {
	const [linha] = await banco
		.select({ total: count() })
		.from(cadastroRecebido)
		.where(and(eq(cadastroRecebido.teamId, teamId), eq(cadastroRecebido.status, 'pendente')));
	return Number(linha?.total ?? 0);
}

/** Quem revisa a fila e recebe os avisos dela: líderes e conselheiros da equipe. */
export async function revisoresDaEquipe(banco: Database, teamId: string): Promise<string[]> {
	const linhas = await banco
		.selectDistinct({ id: person.id })
		.from(personRole)
		.innerJoin(role, eq(role.id, personRole.roleId))
		.innerJoin(person, eq(person.id, personRole.personId))
		.where(
			and(
				eq(person.teamId, teamId),
				isNull(person.deletedAt),
				inArray(role.key, ['lider', 'conselheiro']),
				naoEhMaster(person.id)
			)
		);
	return linhas.map((l) => l.id);
}

/**
 * Avisa quem revisa: um aviso por dia, não um por envio. Sem nomes no texto, porque a
 * notificação pode aparecer na tela bloqueada do celular (C-16).
 */
export async function avisarRevisores(
	banco: Database,
	teamId: string,
	aviso: { chave: string; titulo: string; texto: string }
): Promise<void> {
	const hoje = new Date().toISOString().slice(0, 10);
	for (const personId of await revisoresDaEquipe(banco, teamId)) {
		await notificarPessoa(banco, {
			teamId,
			personId,
			kind: 'sistema',
			title: aviso.titulo,
			body: aviso.texto,
			href: '/pessoas/cadastros',
			dedupeKey: `${aviso.chave}:${hoje}`
		});
	}
}
