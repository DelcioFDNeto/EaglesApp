import { api } from '$lib/api';
import { ehIphone, estaInstalado } from './navegador';
import {
	base64UrlParaBytes,
	bytesParaBase64Url,
	mesmaChave,
	type AlertasDaPessoa,
	type Aparelho
} from './regras';

/**
 * Liga e desliga os alertas DESTE aparelho: a assinatura no navegador e o registro no servidor. Os
 * erros já vêm em palavras para a tela.
 */

const ROTA = '/api/notificacoes/push';

function suportaAlertas(): boolean {
	return 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
}

async function assinaturaDaqui(): Promise<PushSubscription | null> {
	if (!suportaAlertas()) return null;
	try {
		// `getRegistration`, e não `ready`: sem service worker, `ready` nunca responde.
		const registro = await navigator.serviceWorker.getRegistration();
		return (await registro?.pushManager.getSubscription()) ?? null;
	} catch {
		return null;
	}
}

function chaveDa(assinatura: PushSubscription): string | null {
	const chave = assinatura.options?.applicationServerKey;
	return chave ? bytesParaBase64Url(new Uint8Array(chave)) : null;
}

async function pedir(pedido: Promise<Response>, falha: string): Promise<void> {
	const res = await pedido.catch(() => null);
	if (!res) throw new Error('Sem conexão. Tente de novo quando a internet voltar.');
	if (!res.ok) throw new Error((await res.json().catch(() => null))?.erro ?? falha);
}

async function comPrazo<T>(espera: Promise<T>, ms: number, aviso: string): Promise<T> {
	let relogio: ReturnType<typeof setTimeout> | undefined;
	const prazo = new Promise<never>((_, falhar) => {
		relogio = setTimeout(() => falhar(new Error(aviso)), ms);
	});
	try {
		return await Promise.race([espera, prazo]);
	} finally {
		clearTimeout(relogio);
	}
}

export async function lerAparelho(): Promise<Aparelho> {
	const suporta = suportaAlertas();
	const assinatura = await assinaturaDaqui();
	return {
		suporta,
		iphone: ehIphone(),
		instalado: estaInstalado(),
		permissao: suporta ? Notification.permission : 'default',
		endpoint: assinatura?.endpoint ?? null,
		chave: assinatura ? chaveDa(assinatura) : null
	};
}

/** `null` quando não dá para saber: sem conexão, ou o servidor não respondeu. */
export async function buscarAlertasDaPessoa(): Promise<AlertasDaPessoa | null> {
	const res = await api.get(ROTA).catch(() => null);
	const dados = res?.ok ? await res.json().catch(() => null) : null;
	if (!dados) return null;
	return {
		chave: typeof dados.vapidPublicKey === 'string' ? dados.vapidPublicKey : null,
		notificacoesLigadas: dados.notificacoesAtivasNoSistema === true,
		desligadosNasPreferencias: dados.desligadosNasPreferencias === true,
		endpoints: (dados.assinaturas ?? []).map((a: { endpoint: string }) => a.endpoint)
	};
}

export async function ligarAlertas(chave: string): Promise<'ligado' | 'bloqueado'> {
	// O pedido vem antes de tudo: o iPhone só o mostra em resposta direta ao toque.
	const permissao = await Notification.requestPermission();
	if (permissao === 'denied') return 'bloqueado';
	if (permissao !== 'granted') {
		throw new Error('O navegador não recebeu sua permissão. Tente de novo e toque em Permitir.');
	}

	const registro = await comPrazo(
		navigator.serviceWorker.ready,
		10_000,
		'O app ainda está terminando de se instalar neste navegador. Tente de novo em instantes.'
	);
	let assinatura: PushSubscription | null;
	try {
		assinatura = await registro.pushManager.getSubscription();
		if (assinatura && !mesmaChave(chaveDa(assinatura), chave)) {
			await assinatura.unsubscribe();
			assinatura = null;
		}
		assinatura ??= await registro.pushManager.subscribe({
			userVisibleOnly: true,
			applicationServerKey: base64UrlParaBytes(chave)
		});
	} catch {
		throw new Error('Este navegador não conseguiu ativar os alertas. Tente de novo mais tarde.');
	}

	const { endpoint, keys } = assinatura.toJSON();
	await pedir(
		api.post(ROTA, { endpoint, keys }),
		'Não foi possível ativar os alertas neste aparelho.'
	);
	return 'ligado';
}

export async function desligarNesteAparelho(): Promise<void> {
	const assinatura = await assinaturaDaqui();
	if (!assinatura) return;
	// Basta um dos dois: sem a assinatura no navegador nada mais chega aqui, e o servidor esquece o
	// endereço no próximo envio.
	const [navegador, servidor] = await Promise.allSettled([
		assinatura.unsubscribe(),
		pedir(
			api.delete(`${ROTA}?endpoint=${encodeURIComponent(assinatura.endpoint)}`),
			'Não foi possível desativar os alertas.'
		)
	]);
	if (navegador.status === 'rejected' && servidor.status === 'rejected') throw servidor.reason;
}

export async function desligarEmTodos(): Promise<void> {
	await pedir(api.delete(ROTA), 'Não foi possível desativar os alertas.');
	await (await assinaturaDaqui())?.unsubscribe().catch(() => {});
}

/** Antes de encerrar a sessão, para o próximo a usar o aparelho não receber os avisos de quem saiu. */
export async function desligarAoSair(): Promise<void> {
	await comPrazo(desligarNesteAparelho(), 4_000, 'demorou').catch(() => {});
}

/**
 * Depois de entrar: se a sessão anterior acabou sem "Sair", a assinatura daqui ainda é de quem usou
 * o aparelho antes. Só mexe quando o servidor confirma que ela não é desta pessoa.
 */
export async function conferirDono(): Promise<void> {
	const assinatura = await assinaturaDaqui();
	if (!assinatura) return;
	const pessoa = await buscarAlertasDaPessoa();
	if (pessoa && !pessoa.endpoints.includes(assinatura.endpoint)) {
		await assinatura.unsubscribe().catch(() => {});
	}
}
