import { json } from '@sveltejs/kit';
import { and, count, eq } from 'drizzle-orm';
import { db } from '$server/db';
import { cadastroRecebido, team } from '$server/db/schema';
import { checkRateLimit, RULES } from '$server/auth/ratelimit';
import { linkPorToken } from '$server/cadastro/link';
import { fichaSchema, lerFotoDataUrl, normalizarFicha } from '$server/cadastro/ficha';
import { validarArquivo } from '$server/arquivos/validacao';
import { comprimirParaWebP } from '$server/arquivos/comprimir-webp';
import { consultarCep } from '$server/cadastro/cep';
import { revisoresDaEquipe } from '$server/cadastro/fila';
import { listarEdicoesOutside, resolverEntradaEquipe } from '$server/cadastro/outside';
import { notificarPessoa } from '$server/notificacoes/motor';
import { ANO_ENTRADA_MINIMO, anoEntradaMaximo } from '$shared/cadastro';

/**
 * Link de cadastro (público). Quem tem o link preenche a própria ficha; ela
 * entra na fila e só vira pessoa quando a liderança aprova.
 *
 * Proteções: token de 128 bits, limite por IP, armadilha para robôs, teto de
 * fichas pendentes por equipe. O link nunca dá acesso ao app.
 */

/** Teto de fichas esperando revisão: protege o banco de um link vazado. */
const MAX_PENDENTES = 300;

const LINK_INVALIDO = {
	valido: false,
	erro: 'Este link de cadastro não vale mais. Peça o link atualizado a quem enviou.'
};

export const GET = async ({ params, getClientAddress }) => {
	if (!checkRateLimit(`link:ip:${getClientAddress()}`, RULES.linkPorIp).allowed) {
		return json({ erro: 'Muitas tentativas. Tente de novo mais tarde.' }, { status: 429 });
	}
	const banco = db();
	const link = await linkPorToken(banco, params.token);
	if (!link) return json(LINK_INVALIDO, { status: 404 });

	const [[equipe], edicoesOutside] = await Promise.all([
		banco
			.select({ nome: team.name })
			.from(team)
			.where(eq(team.id, link.teamId))
			.limit(1),
		listarEdicoesOutside(banco, link.teamId)
	]);

	return json({
		valido: true,
		equipe: equipe?.nome ?? 'Eagles',
		expiraEm: link.expiraEm,
		edicoesOutside: edicoesOutside.map((e) => ({ id: e.id, ano: e.ano, nome: e.nome })),
		anoEntradaMinimo: ANO_ENTRADA_MINIMO,
		anoEntradaMaximo: anoEntradaMaximo()
	});
};

export const POST = async ({ params, request, getClientAddress }) => {
	if (!checkRateLimit(`ficha:ip:${getClientAddress()}`, RULES.fichaPorIp).allowed) {
		return json(
			{ erro: 'Muitos envios deste aparelho ou rede. Tente de novo em uma hora.' },
			{ status: 429 }
		);
	}

	const banco = db();
	const link = await linkPorToken(banco, params.token);
	if (!link) return json(LINK_INVALIDO, { status: 404 });

	const parsed = fichaSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Confira os dados.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}

	// Robô preencheu o campo escondido: responde como se desse certo e não grava.
	if (parsed.data.site) return json({ ok: true, menor: false }, { status: 201 });

	const ficha = normalizarFicha(parsed.data);
	if ('erro' in ficha) return json(ficha, { status: 400 });

	const [{ total } = { total: 0 }] = await banco
		.select({ total: count() })
		.from(cadastroRecebido)
		.where(and(eq(cadastroRecebido.teamId, link.teamId), eq(cadastroRecebido.status, 'pendente')));
	if (Number(total) >= MAX_PENDENTES) {
		return json(
			{ erro: 'O cadastro está temporariamente cheio. Avise quem enviou o link.' },
			{ status: 429 }
		);
	}

	// Edição do Outside / ano de entrada na equipe (só maior de idade).
	if (
		!ficha.menor &&
		(ficha.respostas.entradaOutsideId !== null ||
			ficha.respostas.entradaAno !== null ||
			ficha.respostas.aindaSemOutside === true)
	) {
		const resolvida = await resolverEntradaEquipe(banco, link.teamId, {
			entradaAno: ficha.respostas.entradaAno,
			entradaOutsideId: ficha.respostas.entradaOutsideId,
			aindaSemOutside: ficha.respostas.aindaSemOutside
		});
		if (!resolvida.ok) {
			return json({ erro: resolvida.erro, campo: resolvida.campo }, { status: 400 });
		}
		ficha.respostas.entradaAno = resolvida.valor.entradaAno;
		ficha.respostas.entradaOutsideId = resolvida.valor.entradaOutsideId;
		ficha.respostas.entradaOutsideNome = resolvida.valor.entradaOutsideNome;
		ficha.respostas.aindaSemOutside = resolvida.valor.aindaSemOutside;
	}

	// Bairro e cidade pelo CEP. Falhar aqui não impede o envio.
	if (ficha.respostas.cep) {
		const regiao = await consultarCep(ficha.respostas.cep);
		if (regiao === null) {
			return json(
				{ erro: 'Não encontramos esse CEP. Confira os números.', campo: 'cep' },
				{ status: 400 }
			);
		}
		if (regiao) Object.assign(ficha.respostas, regiao);
	}

	// Foto (só de maior): o tipo é conferido pelo conteúdo, e ela é guardada
	// já comprimida. Vira arquivo do app só na aprovação.
	let foto: { base64: string; mime: string } | null = null;
	if (ficha.foto) {
		const lida = lerFotoDataUrl(ficha.foto);
		const valida = lida
			? validarArquivo({
					bytes: lida.bytes,
					filename: 'foto-do-cadastro',
					mimeType: lida.mime,
					scope: 'perfil_foto'
				})
			: null;
		if (!valida?.ok) {
			return json({ erro: 'Envie a foto em JPG, PNG ou WebP.', campo: 'foto' }, { status: 400 });
		}
		const webp = await comprimirParaWebP({
			bytes: valida.bytes,
			qualidade: 85,
			larguraMaxima: 800
		});
		foto = webp.ok
			? { base64: Buffer.from(webp.bytes).toString('base64'), mime: webp.mimeType }
			: { base64: valida.dataBase64, mime: valida.mimeType };
	}

	await banco.insert(cadastroRecebido).values({
		teamId: link.teamId,
		linkId: link.id,
		nome: ficha.nome,
		nascimento: ficha.nascimento,
		menor: ficha.menor,
		email: ficha.email,
		telefone: ficha.telefone,
		respostas: ficha.respostas,
		aceiteEm: ficha.aceite ? new Date() : null,
		fotoBase64: foto?.base64 ?? null,
		fotoMime: foto?.mime ?? null
	});

	// Um aviso por dia para quem revisa, não um por ficha. O nome não vai no
	// aviso: a notificação pode aparecer na tela bloqueada do celular.
	const hoje = new Date().toISOString().slice(0, 10);
	for (const personId of await revisoresDaEquipe(banco, link.teamId)) {
		await notificarPessoa(banco, {
			teamId: link.teamId,
			personId,
			kind: 'sistema',
			title: 'Fichas novas pelo link de cadastro',
			body: 'Há fichas esperando revisão em Pessoas.',
			href: '/pessoas/cadastros',
			dedupeKey: `cadastro-link:${hoje}`
		});
	}

	return json({ ok: true, menor: ficha.menor }, { status: 201 });
};
