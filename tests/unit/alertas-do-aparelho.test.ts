/**
 * Alertas por aparelho: "Ativo" fala deste aparelho, e desligar aqui não cala os outros. O navegador
 * e o servidor são simulados; a rota de verdade tem os testes dela em `api-integracoes-notificacoes`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	base64UrlParaBytes,
	bytesParaBase64Url,
	outrosAparelhos,
	situacaoDosAlertas,
	type AlertasDaPessoa,
	type Aparelho
} from '../../src/lib/alertas/regras';
import {
	buscarAlertasDaPessoa,
	conferirDono,
	desligarAoSair,
	desligarEmTodos,
	desligarNesteAparelho,
	lerAparelho,
	ligarAlertas
} from '../../src/lib/alertas/aparelho';

const fez = vi.hoisted(() => vi.fn());
vi.mock('../../src/lib/emblemas/estado.svelte', () => ({ emblemas: { fez } }));

/** Chave pública de exemplo, a mesma dos testes da rota. */
const CHAVE =
	'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const CHAVE_ANTIGA = bytesParaBase64Url(new Uint8Array(65).fill(7));
const AQUI = 'https://push.exemplo.test/este-aparelho';
const OUTRO = 'https://push.exemplo.test/outro-aparelho';

const aparelho = (dados: Partial<Aparelho> = {}): Aparelho => ({
	suporta: true,
	iphone: false,
	instalado: false,
	permissao: 'granted',
	endpoint: null,
	chave: null,
	...dados
});
const pessoa = (dados: Partial<AlertasDaPessoa> = {}): AlertasDaPessoa => ({
	chave: CHAVE,
	notificacoesLigadas: true,
	desligadosNasPreferencias: false,
	endpoints: [],
	...dados
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	fez.mockClear();
});

describe('situação dos alertas neste aparelho', () => {
	it('recebe: a assinatura daqui está no servidor, em nome da pessoa', () => {
		const daqui = aparelho({ endpoint: AQUI, chave: CHAVE });
		const minha = pessoa({ endpoints: [AQUI, OUTRO] });
		expect(situacaoDosAlertas(daqui, minha)).toBe('ativo');
		expect(outrosAparelhos(daqui, minha)).toBe(1);
	});

	it('quem ativou só no outro aparelho não recebe neste', () => {
		const minha = pessoa({ endpoints: [OUTRO] });
		expect(situacaoDosAlertas(aparelho(), minha)).toBe('inativo');
		expect(outrosAparelhos(aparelho(), minha)).toBe(1);
	});

	it('a assinatura daqui é de quem usou o aparelho antes', () => {
		const daqui = aparelho({ endpoint: AQUI, chave: CHAVE });
		expect(situacaoDosAlertas(daqui, pessoa())).toBe('inativo');
		expect(outrosAparelhos(daqui, pessoa())).toBe(0);
	});

	it('feita com uma chave que o sistema trocou, não recebe mais nada', () => {
		const daqui = aparelho({ endpoint: AQUI, chave: CHAVE_ANTIGA });
		const minha = pessoa({ endpoints: [AQUI] });
		expect(situacaoDosAlertas(daqui, minha)).toBe('inativo');
		expect(outrosAparelhos(daqui, minha)).toBe(0);
	});

	it('navegador que não diz a chave: vale o que o servidor registrou', () => {
		const daqui = aparelho({ endpoint: AQUI });
		expect(situacaoDosAlertas(daqui, pessoa({ endpoints: [AQUI] }))).toBe('ativo');
	});

	it.each([
		['bloqueado no navegador', aparelho({ permissao: 'denied' }), pessoa(), 'bloqueado'],
		[
			'sistema sem chave de envio, mesmo para quem já tinha ativado',
			aparelho({ endpoint: AQUI }),
			pessoa({ chave: null, endpoints: [AQUI] }),
			'sem_chave'
		],
		[
			'a pessoa desligou os alertas em Preferências, e nada chega a este aparelho',
			aparelho({ endpoint: AQUI }),
			pessoa({ desligadosNasPreferencias: true, endpoints: [AQUI] }),
			'desligado_nas_preferencias'
		],
		[
			'iPhone fora da tela de início',
			aparelho({ suporta: false, iphone: true }),
			pessoa(),
			'instalar_antes'
		],
		[
			'iPhone antigo, já na tela de início',
			aparelho({ suporta: false, iphone: true, instalado: true }),
			pessoa(),
			'sem_suporte'
		],
		['navegador sem alertas', aparelho({ suporta: false }), pessoa(), 'sem_suporte']
	] as const)('%s', (_caso, daqui, minha, situacao) => {
		expect(situacaoDosAlertas(daqui, minha)).toBe(situacao);
	});

	it('a chave vai e volta sem mudar', () => {
		expect(base64UrlParaBytes(CHAVE)).toHaveLength(65);
		expect(bytesParaBase64Url(base64UrlParaBytes(CHAVE))).toBe(CHAVE);
	});
});

type Local = { endpoint: string; chave: string };

/** Um navegador com (ou sem) assinatura, do jeito que a Push API o descreve. */
function navegador({
	local = null as Local | null,
	resposta = 'granted' as NotificationPermission,
	agente = 'Mozilla/5.0 (Linux; Android 14)',
	dedos = 5,
	registrado = true,
	pronto = Promise.resolve()
} = {}) {
	let guardada: ReturnType<typeof assinar> | null = null;
	const assinar = ({ endpoint, chave }: Local) => ({
		endpoint,
		options: { applicationServerKey: base64UrlParaBytes(chave).buffer },
		toJSON: () => ({ endpoint, keys: { p256dh: 'p'.repeat(20), auth: 'a'.repeat(20) } }),
		unsubscribe: vi.fn(async () => {
			guardada = null;
			return true;
		})
	});
	if (local) guardada = assinar(local);
	const subscribe = vi.fn(async (opcoes: { applicationServerKey: Uint8Array }) => {
		guardada = assinar({ endpoint: AQUI, chave: bytesParaBase64Url(opcoes.applicationServerKey) });
		return guardada;
	});
	const registro = { pushManager: { getSubscription: async () => guardada, subscribe } };
	const Notificacao = {
		permission: 'default' as NotificationPermission,
		requestPermission: vi.fn(async () => (Notificacao.permission = resposta))
	};
	vi.stubGlobal('navigator', {
		userAgent: agente,
		maxTouchPoints: dedos,
		serviceWorker: {
			ready: pronto.then(() => registro),
			getRegistration: async () => (registrado ? registro : undefined)
		}
	});
	vi.stubGlobal('Notification', Notificacao);
	vi.stubGlobal('window', {
		Notification: Notificacao,
		PushManager: class {},
		matchMedia: () => ({ matches: false })
	});
	return { subscribe, pedir: Notificacao.requestPermission, atual: () => guardada };
}

/** O servidor de alertas: os aparelhos que a pessoa registrou. `cai`: sem rede. */
function servidor({
	endpoints = [] as string[],
	desligados = undefined as boolean | undefined,
	cai = false,
	recusa = false
} = {}) {
	const registrados = new Set(endpoints);
	const pedidos: string[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn(async (caminho: string, { method, body }: RequestInit = {}) => {
			pedidos.push(`${method} ${caminho}`);
			if (cai) throw new TypeError('Failed to fetch');
			if (recusa) return Response.json({ erro: 'O servidor recusou.' }, { status: 500 });
			if (method === 'POST') registrados.add(JSON.parse(String(body)).endpoint);
			if (method === 'DELETE') {
				const um = new URL(caminho, 'https://eagles.test').searchParams.get('endpoint');
				if (um) registrados.delete(um);
				else registrados.clear();
			}
			return Response.json({
				vapidPublicKey: CHAVE,
				notificacoesAtivasNoSistema: true,
				desligadosNasPreferencias: desligados,
				assinaturas: [...registrados].map((endpoint) => ({ id: 'x', endpoint }))
			});
		})
	);
	return { registrados, pedidos };
}

describe('ler o aparelho e o que o servidor sabe', () => {
	it('conta a assinatura e a chave com que foi feita', async () => {
		navegador({ local: { endpoint: AQUI, chave: CHAVE } });
		expect(await lerAparelho()).toMatchObject({ suporta: true, endpoint: AQUI, chave: CHAVE });
	});

	it('sem service worker registrado, não fica esperando por ele', async () => {
		navegador({ registrado: false, pronto: new Promise(() => {}) });
		expect(await lerAparelho()).toMatchObject({ suporta: true, endpoint: null });
	});

	it.each([
		['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5, true],
		['iPad, que se apresenta como Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, true],
		['Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, false],
		['Android', 'Mozilla/5.0 (Linux; Android 14)', 5, false]
	])('%s', async (_nome, agente, dedos, iphone) => {
		navegador({ agente, dedos });
		expect((await lerAparelho()).iphone).toBe(iphone);
	});

	it('conta o que a pessoa desligou em Preferências; a API de antes não diz', async () => {
		servidor({ desligados: true });
		expect(await buscarAlertasDaPessoa()).toMatchObject({ desligadosNasPreferencias: true });
		servidor();
		expect(await buscarAlertasDaPessoa()).toMatchObject({ desligadosNasPreferencias: false });
	});

	it('sem resposta do servidor, não inventa um estado', async () => {
		servidor({ recusa: true });
		expect(await buscarAlertasDaPessoa()).toBeNull();
		servidor({ cai: true });
		expect(await buscarAlertasDaPessoa()).toBeNull();
	});
});

describe('ligar os alertas neste aparelho', () => {
	it('pede a permissão, assina com a chave do sistema e registra', async () => {
		const aqui = navegador();
		const { registrados } = servidor({ endpoints: [OUTRO] });
		expect(await ligarAlertas(CHAVE)).toBe('ligado');
		expect(aqui.subscribe).toHaveBeenCalledWith(
			expect.objectContaining({ userVisibleOnly: true, applicationServerKey: expect.anything() })
		);
		expect([...registrados]).toEqual([OUTRO, AQUI]);
		expect(situacaoDosAlertas(await lerAparelho(), (await buscarAlertasDaPessoa())!)).toBe('ativo');
		expect(fez).toHaveBeenCalledOnce();
	});

	it('sem a permissão, não registra: bloqueou ou fechou o pedido sem responder', async () => {
		const { pedidos } = servidor();
		const bloqueou = navegador({ resposta: 'denied' });
		expect(await ligarAlertas(CHAVE)).toBe('bloqueado');
		expect(bloqueou.subscribe).not.toHaveBeenCalled();
		const fechou = navegador({ resposta: 'default' });
		await expect(ligarAlertas(CHAVE)).rejects.toThrow('toque em Permitir');
		expect(fechou.subscribe).not.toHaveBeenCalled();
		expect(pedidos).toEqual([]);
		expect(fez).not.toHaveBeenCalled();
	});

	it('assinatura feita com outra chave é refeita; com a mesma, aproveitada', async () => {
		servidor();
		const antiga = navegador({ local: { endpoint: AQUI, chave: CHAVE_ANTIGA } });
		await ligarAlertas(CHAVE);
		expect(antiga.subscribe).toHaveBeenCalledOnce();
		expect((await lerAparelho()).chave).toBe(CHAVE);

		const mesma = navegador({ local: { endpoint: AQUI, chave: CHAVE } });
		await ligarAlertas(CHAVE);
		expect(mesma.subscribe).not.toHaveBeenCalled();
	});

	it('conta o que deu errado', async () => {
		navegador();
		servidor({ recusa: true });
		await expect(ligarAlertas(CHAVE)).rejects.toThrow('O servidor recusou.');
	});

	it('com o aplicativo ainda se instalando, avisa em vez de ficar rodando', async () => {
		vi.useFakeTimers();
		navegador({ pronto: new Promise(() => {}) });
		servidor();
		const tentativa = expect(ligarAlertas(CHAVE)).rejects.toThrow(/Tente de novo/);
		await vi.advanceTimersByTimeAsync(15_000);
		await tentativa;
	});
});

describe('desligar os alertas', () => {
	const daqui = { endpoint: AQUI, chave: CHAVE };

	it('neste aparelho: os outros continuam recebendo', async () => {
		const aqui = navegador({ local: daqui });
		const { registrados } = servidor({ endpoints: [AQUI, OUTRO] });
		await desligarNesteAparelho();
		expect([...registrados]).toEqual([OUTRO]);
		expect(aqui.atual()).toBeNull();
	});

	it('num aparelho que não recebe, não apaga os alertas dos outros', async () => {
		navegador();
		const { registrados, pedidos } = servidor({ endpoints: [OUTRO] });
		await desligarNesteAparelho();
		expect([...registrados]).toEqual([OUTRO]);
		expect(pedidos).toEqual([]);
	});

	it('sem rede, o aparelho para de receber do mesmo jeito', async () => {
		const aqui = navegador({ local: daqui });
		servidor({ endpoints: [AQUI], cai: true });
		await desligarNesteAparelho();
		expect(aqui.atual()).toBeNull();
	});

	it('se nem o navegador nem o servidor desligaram, avisa', async () => {
		const aqui = navegador({ local: daqui });
		aqui.atual()!.unsubscribe.mockRejectedValue(new Error('sem rede'));
		servidor({ endpoints: [AQUI], cai: true });
		await expect(desligarNesteAparelho()).rejects.toThrow();
	});

	it('em todos os aparelhos, inclusive neste', async () => {
		const aqui = navegador({ local: daqui });
		const { registrados } = servidor({ endpoints: [AQUI, OUTRO] });
		await desligarEmTodos();
		expect([...registrados]).toEqual([]);
		expect(aqui.atual()).toBeNull();
	});

	it('em todos, sem o servidor: avisa e não mexe em nada', async () => {
		const aqui = navegador({ local: daqui });
		servidor({ endpoints: [AQUI, OUTRO], recusa: true });
		await expect(desligarEmTodos()).rejects.toThrow('O servidor recusou.');
		expect(aqui.atual()).not.toBeNull();
	});
});

describe('trocar de conta no mesmo aparelho', () => {
	const daqui = { endpoint: AQUI, chave: CHAVE };

	it('quem sai deixa de receber aqui, e só aqui', async () => {
		const aqui = navegador({ local: daqui });
		const { registrados } = servidor({ endpoints: [AQUI, OUTRO] });
		await desligarAoSair();
		expect([...registrados]).toEqual([OUTRO]);
		expect(aqui.atual()).toBeNull();
	});

	it('sair não depende dos alertas: sem suporte, com erro ou com o servidor parado', async () => {
		vi.stubGlobal('navigator', { userAgent: '', maxTouchPoints: 0 });
		vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
		await desligarAoSair();

		const aqui = navegador({ local: daqui });
		aqui.atual()!.unsubscribe.mockRejectedValue(new Error('falhou'));
		servidor({ cai: true });
		await desligarAoSair();

		vi.useFakeTimers();
		navegador({ local: daqui });
		vi.stubGlobal('fetch', () => new Promise(() => {}));
		const saida = desligarAoSair();
		await vi.advanceTimersByTimeAsync(5_000);
		await saida;
	});

	it('quem entra não herda os alertas de quem usou o aparelho antes', async () => {
		const aqui = navegador({ local: daqui });
		servidor({ endpoints: [OUTRO] });
		await conferirDono();
		expect(aqui.atual()).toBeNull();
	});

	it('quem volta a entrar no próprio aparelho continua recebendo', async () => {
		const aqui = navegador({ local: daqui });
		servidor({ endpoints: [AQUI] });
		await conferirDono();
		expect(aqui.atual()).not.toBeNull();
	});

	it('sem saber de quem é a assinatura, não mexe nela', async () => {
		const aqui = navegador({ local: daqui });
		servidor({ cai: true });
		await conferirDono();
		expect(aqui.atual()).not.toBeNull();
	});

	it('aparelho sem alertas não faz pedido nenhum ao servidor', async () => {
		navegador();
		const { pedidos } = servidor();
		await conferirDono();
		await desligarAoSair();
		expect(pedidos).toEqual([]);
	});
});
