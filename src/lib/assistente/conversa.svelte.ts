/**
 * A conversa com o assistente: só na memória do app. Sobrevive à troca de
 * tela, some ao recarregar a página e ao sair da conta (`sessao.limpar`).
 * Nada vai para o armazenamento do aparelho nem fica no servidor.
 */
import { api } from '$lib/api';
import type { RespostaConversa } from '$shared/conversa-ia';
import { historicoParaEnvio, novoId, podeEnviar, type MensagemTela } from './historico';

let id = $state('');
let mensagens = $state<MensagemTela[]>([]);
let enviando = $state(false);
let restantes = $state<number | null>(null);

export const conversa = {
	get mensagens(): MensagemTela[] {
		return mensagens;
	},
	get enviando(): boolean {
		return enviando;
	},
	/** Mensagens que ainda cabem no limite do dia (depois da primeira resposta). */
	get restantes(): number | null {
		return restantes;
	},

	async enviar(texto: string): Promise<void> {
		if (!podeEnviar(texto, enviando)) return;
		if (!id) id = novoId();
		const daConversa = id;
		const nova = texto.trim();
		const corpo = { conversa: id, mensagens: historicoParaEnvio(mensagens, nova) };
		mensagens.push({ id: novoId(), papel: 'pessoa', texto: nova });
		enviando = true;
		try {
			const res = await api.post('/api/ia/conversa', corpo);
			const d = await res.json().catch(() => ({}));
			// "Nova conversa" (ou sair da conta) durante a espera: a resposta não é desta.
			if (daConversa !== id) return;
			if (res.ok) {
				const r = d as RespostaConversa;
				restantes = r.restantes;
				mensagens.push({
					id: novoId(),
					papel: 'assistente',
					tipo: 'resposta',
					texto: r.resposta,
					aviso: r.aviso,
					atalhos: r.atalhos
				});
			} else {
				mensagens.push({
					id: novoId(),
					papel: 'erro',
					texto: d.erro ?? 'Não foi possível responder agora. Tente de novo.'
				});
			}
		} catch {
			if (daConversa === id) {
				mensagens.push({ id: novoId(), papel: 'erro', texto: 'Sem conexão. Tente de novo.' });
			}
		} finally {
			if (daConversa === id) enviando = false;
		}
	},

	adicionar(m: MensagemTela): void {
		mensagens.push(m);
	},

	nova(): void {
		id = '';
		mensagens = [];
		enviando = false;
	},

	limpar(): void {
		this.nova();
		restantes = null;
	}
};
