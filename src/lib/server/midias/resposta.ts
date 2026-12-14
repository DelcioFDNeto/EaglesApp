import { json } from '@sveltejs/kit';
import {
	ArquivoRecusado,
	MENSAGEM_NAO_CONFIGURADO,
	MidiasForaDoAr,
	MidiasNaoConfiguradas,
	mensagemForaDoAr
} from './cliente';

/**
 * A resposta da API para uma falha do serviço de mídias, ou `null` se o erro
 * não é dele (e deve seguir adiante): não configurado ou fora do ar → 503;
 * arquivo recusado → 400 com a frase do serviço.
 */
export function respostaDeFalhaDasMidias(
	erro: unknown,
	oQue: 'a arte' | 'a imagem' | 'o arquivo' | 'a foto'
): Response | null {
	if (erro instanceof MidiasNaoConfiguradas) {
		return json({ erro: MENSAGEM_NAO_CONFIGURADO }, { status: 503 });
	}
	if (erro instanceof ArquivoRecusado) {
		return json({ erro: erro.message, codigo: erro.codigo }, { status: 400 });
	}
	if (erro instanceof MidiasForaDoAr) {
		console.error('[midias]', erro.message, erro.cause ?? '');
		return json({ erro: mensagemForaDoAr(oQue) }, { status: 503 });
	}
	return null;
}
