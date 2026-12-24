import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { aiInteractionLog } from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import { emEventos } from '$server/http/eventos';
import { carregarConfigIa } from '$server/ia/config';
import { prepararParaOuvir, quemOuve, transcrever } from '$server/ia/ouvir';
import type { RespostaLlm } from '$server/ia/provedor';
import { usosHoje } from '$server/ia/uso';
import { NOME_DO_ASSISTENTE } from '$shared/assistente';
import {
	LIMITE_DIARIO_AUDIOS,
	MAX_BYTES_DO_AUDIO,
	MAX_SEGUNDOS,
	NAO_DEU_PARA_OUVIR,
	TAXA,
	lerWav,
	temSom,
	type EventoDoAudio
} from '$shared/audio-ia';

/**
 * O Asa ouve (desenho: docs/superpowers/specs/2026-12-24-foto-audio-privacidade-emblemas-design.md).
 *
 * `GET` diz se há quem ouça; com `?preparar=1`, já vai carregando o modelo enquanto a pessoa fala.
 * `POST` recebe o WAV da tela e devolve o que foi dito, para a pessoa conferir e só então enviar.
 *
 * Quem ouve é só o nosso servidor. Nem o áudio nem o texto ficam guardados: o registro de uso diz
 * "Áudio". Arquivo que não seja exatamente som, e som sem voz, não chegam ao modelo.
 */
type Banco = ReturnType<typeof db>;
type Falha = Extract<RespostaLlm, { ok: false }>['motivo'];

const recusar = (status: number, erro: string) => json({ erro }, { status });

/** Exige a flag `ia_assistente` (RN-29) e `ai.use_basic` (RN-26), como a conversa. */
async function quemPede(
	banco: Banco,
	request: Request,
	locals: App.Locals
): Promise<Actor | Response> {
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return recusar(401, 'Não autenticado');
	const { actor } = auth;
	if (!(await flagAtiva(banco, actor.teamId, 'ia_assistente'))) {
		return recusar(403, 'O assistente de IA está desligado nas configurações da equipe.');
	}
	const podeUsar =
		can(actor, 'ai.use_basic', { personId: actor.personId }) ||
		groupsWhere(actor, 'ai.use_basic').length > 0;
	return podeUsar ? actor : recusar(403, 'Você não tem permissão para usar o assistente.');
}

export const GET = async ({ request, locals, url }) => {
	const banco = db();
	const actor = await quemPede(banco, request, locals);
	if (actor instanceof Response) return actor;
	const quem = await quemOuve(await carregarConfigIa(banco, actor.teamId));
	if (quem && url.searchParams.get('preparar') === '1')
		void prepararParaOuvir(quem).catch(() => {});
	return json({ ouve: quem !== null });
};

export const POST = async ({ request, locals }) => {
	const banco = db();
	const actor = await quemPede(banco, request, locals);
	if (actor instanceof Response) return actor;

	const demais = `O áudio pode ter até ${MAX_SEGUNDOS} segundos.`;
	if (Number(request.headers.get('content-length') ?? '0') > MAX_BYTES_DO_AUDIO) {
		return recusar(413, demais);
	}
	const wav = new Uint8Array(await request.arrayBuffer());
	if (wav.byteLength > MAX_BYTES_DO_AUDIO) return recusar(413, demais);
	const amostras = request.headers.get('content-type') === 'audio/wav' ? lerWav(wav) : null;
	if (!amostras) return recusar(400, 'Não deu para abrir este áudio. Grave de novo.');
	if (!temSom(amostras)) return recusar(422, NAO_DEU_PARA_OUVIR);

	if ((await usosHoje(banco, actor.personId, 'audio', new Date())) >= LIMITE_DIARIO_AUDIOS) {
		return recusar(
			429,
			`Limite de ${LIMITE_DIARIO_AUDIOS} áudios por dia atingido. Hoje ainda dá para escrever.`
		);
	}
	const quem = await quemOuve(await carregarConfigIa(banco, actor.teamId));
	if (!quem)
		return recusar(503, `O ${NOME_DO_ASSISTENTE} não está ouvindo agora. Escreva a mensagem.`);

	return emEventos<EventoDoAudio>(async (enviar, sinal) => {
		const r = await transcrever(quem, wav, amostras.length / TAXA, {
			sinal,
			aoEsperar: (naFrente) => enviar({ tipo: 'espera', naFrente })
		});
		// Conta quando o modelo trabalhou, mesmo que não tenha entendido ou a pessoa tenha desistido.
		if (r.ok || r.motivo === 'vazia' || r.motivo === 'cancelada') {
			await registrar(banco, actor, r.ok ? r.tokens : 0);
		}
		enviar(r.ok ? { tipo: 'fim', texto: r.texto } : { tipo: 'erro', erro: porque(r.motivo) });
	});
};

function porque(motivo: Falha): string {
	if (motivo === 'vazia') return NAO_DEU_PARA_OUVIR;
	if (motivo === 'ocupado') {
		return `O ${NOME_DO_ASSISTENTE} está respondendo a outras pessoas. Tente de novo em um minuto.`;
	}
	if (motivo === 'carregando') {
		return `O ${NOME_DO_ASSISTENTE} está acordando. Tente de novo em um minuto.`;
	}
	return `O ${NOME_DO_ASSISTENTE} não conseguiu ouvir agora. Tente de novo em instantes ou escreva.`;
}

/** Só que alguém usou o áudio, nunca o que foi dito. */
async function registrar(banco: Banco, actor: Actor, tokens: number) {
	await banco.insert(aiInteractionLog).values({
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		kind: 'audio',
		permissionUsed: 'ai.use_basic',
		provider: 'ollama',
		promptSummary: 'Áudio',
		tokensEstimated: tokens
	});
}
