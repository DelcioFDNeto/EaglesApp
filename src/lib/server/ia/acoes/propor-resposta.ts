/** As respostas da própria pessoa: se vai ao encontro e se pode fazer a função que recebeu. */
import { respostaAoEncontro } from '$server/eventos/minha-resposta';
import { porQueNaoResponde } from '$server/responsabilidades/resposta';
import { BOTAO_DA_ACAO } from '$shared/acoes-ia';
import { MAX_MOTIVO, type MinhaFuncao } from '$shared/escala';
import {
	opcaoConfirma,
	respostaRapida,
	textoDaResposta,
	type MinhaResposta,
	type OpcaoRsvp
} from '$shared/rsvp';
import { contar, enumerar, type Pedido } from '../direto/comum';
import {
	abrir,
	aindaAberto,
	comLugar,
	podeVerEncontros,
	semAcessoAosEncontros,
	type Encontro
} from '../direto/encontros';
import { VER_ESCALAS, escalas, funcoesCitadas } from '../direto/servico';
import type { OpcaoPedida, Presenca, Servir } from './pedido';
import {
	MAX_ENCONTROS,
	SO_UMA,
	alvos,
	comoProposto,
	daParte,
	minhasFuncoes,
	naoAchei,
	semAlvo,
	soTexto,
	type Proposta
} from './proposta';

// ---------------------------------------------------------------------------
// Presença
// ---------------------------------------------------------------------------

type Espera = {
	e: Encontro;
	opcoes: OpcaoRsvp[];
	minha: MinhaResposta | null;
	opcao: string | null;
	obs: string;
};

/** A opção do encontro que diz o que a pessoa pediu; `null` quando ela precisa escolher. */
function opcaoPara(opcoes: OpcaoRsvp[], pedida: OpcaoPedida | null): string | null {
	if (pedida === null) return null;
	const { vou, naoVou } = respostaRapida(opcoes);
	if (pedida === 'nao_vou') return naoVou?.key ?? null;
	if (opcoes.some((o) => o.key === pedida)) return pedida;
	return pedida === 'talvez' ? null : (vou?.key ?? null);
}

/** A observação; sem a opção "Chegarei atrasado" no encontro, ela é que diz isso. */
function observacao({ opcao, convidados, obs }: Presenca, opcoes: OpcaoRsvp[]): string {
	if (opcoes.some((o) => o.key === opcao)) return obs;
	if (opcao === 'atrasado') return ['Vou chegar atrasado', obs].filter(Boolean).join(': ');
	if (opcao !== 'convidado') return obs;
	const levo = convidados ? contar(convidados, 'convidado', 'convidados') : 'convidado';
	return [`Vou levar ${levo}`, obs].filter(Boolean).join('. ');
}

export async function proporPresenca(p: Pedido, pedido: Presenca): Promise<Proposta | null> {
	if (!podeVerEncontros(p)) return daParte(semAcessoAosEncontros);
	const achados = await alvos(p);
	if (!achados) return naoAchei(p, pedido.explicito);
	if (achados.length === 0 && p.l.tipos.length > 1) {
		// "Vou no culto e no PG": nenhum encontro é os dois. O cartão é do primeiro.
		const doPrimeiro = await proporPresenca(p.com({ tipos: p.l.tipos.slice(0, 1) }), pedido);
		return doPrimeiro && { ...doPrimeiro, aviso: SO_UMA };
	}
	const vem = achados.filter((e) => aindaAberto(p, e)).slice(0, 2 * MAX_ENCONTROS);
	if (vem.length === 0) return semAlvo(p, achados);

	const esperam = (
		await Promise.all(
			vem.map(async (e): Promise<Espera[]> => {
				const r = await respostaAoEncontro(p.banco, p.actor, e);
				if (!r?.opcoes.length) return [];
				const opcao = opcaoPara(r.opcoes, pedido.opcao);
				return [{ e, ...r, opcao, obs: observacao(pedido, r.opcoes) }];
			})
		)
	)
		.flat()
		.slice(0, MAX_ENCONTROS);
	if (esperam.length === 0) {
		const e = vem[0]!;
		return soTexto(
			e.rsvpEnabled
				? `A confirmação de presença em ${comLugar(p, e)} é só para o público dele.`
				: `${comLugar(p, e)} não pede confirmação de presença.`,
			abrir(p, e)
		);
	}

	const deAntes = {
		confirmou: ({ opcoes, minha }: Espera) =>
			opcoes.some((o) => o.key === minha?.option && opcaoConfirma(o)),
		respondeu: ({ minha }: Espera) => minha !== null
	};
	const muda = ({ opcao, minha, obs }: Espera) =>
		opcao === null ||
		minha?.option !== opcao ||
		obs !== '' ||
		(pedido.convidados !== null && minha.guests !== pedido.convidados);
	// "No PG" é o próximo PG; "confirma minha presença", o próximo que ainda falta.
	const citado = !p.l.periodo && (p.palavras.length > 0 || p.l.proximo);
	const escolhido =
		(pedido.deAntes ? esperam.find(deAntes[pedido.deAntes]) : undefined) ??
		(citado ? undefined : esperam.find(muda)) ??
		esperam[0]!;
	if (!muda(escolhido)) return jaRespondeu(p, escolhido);

	const minhas = await minhasFuncoes(
		p,
		esperam.map((x) => x.e)
	);
	const semQuantos = escolhido.opcao === 'convidado' && pedido.convidados === null;
	return {
		texto:
			escolhido.opcao === null
				? `Escolha a sua resposta e toque em ${BOTAO_DA_ACAO.presenca}.`
				: semQuantos
					? `Preenchi a sua resposta. Confira quantos convidados você leva e toque em ${BOTAO_DA_ACAO.presenca}.`
					: `Preenchi a sua resposta. Confira e toque em ${BOTAO_DA_ACAO.presenca}.`,
		acao: {
			tipo: 'presenca',
			encontros: esperam.map(({ e, opcoes, opcao, minha }) => ({
				...comoProposto(p, e),
				opcoes: opcoes.map((o) => ({ ...o, label: p.escrito(o.label) })),
				opcao,
				minha: minha?.option ?? null,
				funcoes: (minhas.get(e.id) ?? [])
					.filter((f) => f.podeResponder && f.resposta !== 'nao_posso')
					.map((f) => p.escrito(f.funcao))
			})),
			encontroId: escolhido.e.id,
			convidados: semQuantos ? escolhido.minha?.guests || 1 : (pedido.convidados ?? 0),
			obs: escolhido.obs.slice(0, 500)
		}
	};
}

function jaRespondeu(p: Pedido, { e, opcoes, minha }: Espera): Proposta {
	const dito = p.escrito(textoDaResposta(opcoes, minha!.option));
	const que = dito.startsWith('Você ') ? `que ${dito.slice('Você '.length)}` : `"${dito}"`;
	return soTexto(`Você já respondeu ${que}: ${comLugar(p, e)}.`, abrir(p, e));
}

// ---------------------------------------------------------------------------
// Escala
// ---------------------------------------------------------------------------

export async function proporServir(p: Pedido, pedido: Servir): Promise<Proposta | null> {
	const { posso, motivo, explicito } = pedido;
	const { funcoes: citadas, usou } = await funcoesCitadas(p);
	const doEncontro = p.com({ sobra: p.l.sobra.filter((w) => !usou.has(w)) });
	const achados = podeVerEncontros(p) ? await alvos(doEncontro) : null;
	if (!achados) return naoAchei(doEncontro, explicito);
	const vem = achados.filter((e) => aindaAberto(p, e));
	if (vem.length === 0) return explicito ? semAlvo(doEncontro, achados) : null;

	const minhas = await minhasFuncoes(p, vem);
	const citada = (f: MinhaFuncao) =>
		citadas.length === 0 || citadas.some((x) => x.nome === f.funcao);
	const dela = vem
		.map((e) => ({ e, funcoes: minhas.get(e.id) ?? [] }))
		.filter((x) => x.funcoes.some(citada));
	if (dela.length === 0) {
		if (!explicito) return null;
		const onde = await escalas(doEncontro.com({ minhas: true, um: false }));
		return onde && daParte(onde);
	}

	const resposta = posso ? 'posso' : 'nao_posso';
	const responde = (f: MinhaFuncao) => f.podeResponder && citada(f);
	const muda = (f: MinhaFuncao) => responde(f) && (f.resposta !== resposta || motivo !== '');
	const respondem = dela.filter((x) => x.funcoes.some(responde)).slice(0, MAX_ENCONTROS);
	const escolhido = respondem.find((x) => x.funcoes.some(muda));
	if (!escolhido) {
		const { e, funcoes } = respondem[0] ?? dela[0]!;
		const f = funcoes.find(respondem.length > 0 ? responde : citada)!;
		const encontro = { status: e.status, startsAt: e.inicio, endsAt: e.fim };
		return soTexto(
			porQueNaoResponde(f.status, encontro, p.agora) ??
				`Você já disse que ${posso ? 'pode' : 'não pode'}: ${enumerar(
					funcoes.filter(responde).map((x) => p.escrito(x.funcao))
				)} em ${comLugar(p, e)}.`,
			VER_ESCALAS
		);
	}
	return {
		texto: `Preenchi a sua resposta à escala. Confira e toque em ${BOTAO_DA_ACAO.servir}.`,
		acao: {
			tipo: 'servir',
			encontros: respondem.map(({ e, funcoes }) => ({
				...comoProposto(p, e),
				funcoes: funcoes
					.filter((f) => f.podeResponder)
					.map((f) => ({ id: f.escalaId, nome: p.escrito(f.funcao) }))
			})),
			encontroId: escolhido.e.id,
			funcoes: escolhido.funcoes.filter(responde).map((f) => f.escalaId),
			posso,
			motivo: posso ? '' : motivo.slice(0, MAX_MOTIVO)
		}
	};
}
