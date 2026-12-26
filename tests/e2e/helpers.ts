import {
	expect,
	type Browser,
	type BrowserContext,
	type Locator,
	type Page
} from '@playwright/test';
import sharp from 'sharp';

export const SENHA_DEV = 'Eagles-desenvolvimento';
export const MINOR_ID = '018f0000-0000-7000-8000-000000000999';

export type MonitorErros = {
	consoleErrors: string[];
	pageErrors: string[];
	serverErrors: string[];
	verificar: () => void;
};

/**
 * Monitora erros inesperados de console, exceções não tratadas e respostas 5xx.
 */
export function monitorarErros(
	page: Page,
	opcoes: {
		permitir401Console?: boolean;
		/** O visitante: a tela pergunta pela escala e pela chamada, e o servidor diz que não é com ele. */
		permitir403Console?: boolean;
		/** Quem lidera, na página de um encontro que ainda não abriu o check-in. */
		permitir404Console?: boolean;
	} = {}
): MonitorErros {
	const consoleErrors: string[] = [];
	const pageErrors: string[] = [];
	const serverErrors: string[] = [];

	page.on('console', (msg) => {
		if (msg.type() !== 'error') return;
		const texto = msg.text();
		if (opcoes.permitir401Console && /status of 401/i.test(texto)) return;
		if (opcoes.permitir403Console && /status of 403/i.test(texto)) return;
		if (opcoes.permitir404Console && /status of 404/i.test(texto)) return;
		consoleErrors.push(texto);
	});
	page.on('pageerror', (err) => {
		pageErrors.push(String(err));
	});
	page.on('response', (res) => {
		if (res.status() >= 500) {
			serverErrors.push(`${res.status()} ${res.url()}`);
		}
	});

	return {
		consoleErrors,
		pageErrors,
		serverErrors,
		verificar() {
			expect(consoleErrors, 'Não deve haver console.error').toEqual([]);
			expect(pageErrors, 'Não deve haver exceções de página').toEqual([]);
			expect(serverErrors, 'Não deve haver respostas HTTP 5xx').toEqual([]);
		}
	};
}

/**
 * O celular de alguém: nada guardado, e nenhum erro inesperado até fechar. Com `alertas`, o navegador
 * dele recebe alertas, com esse nome.
 */
export async function abrirCelular(browser: Browser, alertas?: string) {
	const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } });
	if (alertas) await simularAlertas(contexto, alertas);
	const tela = await contexto.newPage();
	const erros = monitorarErros(tela);
	return {
		tela,
		fechar: async () => {
			// Fora o corte de rede que o próprio teste faz.
			expect(erros.consoleErrors.filter((e) => !/ERR_FAILED/.test(e))).toEqual([]);
			expect(erros.pageErrors).toEqual([]);
			expect(erros.serverErrors).toEqual([]);
			await contexto.close();
		}
	};
}

type EstadoSessao = Awaited<ReturnType<BrowserContext['storageState']>>;

/**
 * Sessões já abertas, por identificador. O servidor aceita 20 logins por IP a cada
 * 5 minutos (`ratelimit.ts`); entrando uma vez por pessoa, a suíte fica longe disso.
 * Vale para o worker inteiro (`workers: 1`). Só guarda sessões da senha padrão.
 */
const sessoes = new Map<string, EstadoSessao>();

/** Devolve true se a sessão guardada ainda vale e já está aberta na página. */
async function retomarSessao(page: Page, estado: EstadoSessao): Promise<boolean> {
	const itens = estado.origins.flatMap((o) => o.localStorage);
	const token = itens.find((i) => i.name === 'eagles_token')?.value;
	if (!token) return false;
	// Sessão encerrada no meio da suíte (ex.: "sair" no E2E 06): o servidor recusa.
	const conferida = await page.request.get('/api/auth/me', {
		headers: { Authorization: `Bearer ${token}` }
	});
	if (!conferida.ok()) return false;

	await page.context().addCookies(estado.cookies);
	// Uma página da mesma origem, sem lógica do app, só para gravar o localStorage.
	await page.goto('/manifest.webmanifest');
	await page.evaluate((lista) => {
		for (const { name, value } of lista) localStorage.setItem(name, value);
	}, itens);
	await page.goto('/inicio', { waitUntil: 'networkidle' });
	return true;
}

export async function entrarComo(
	page: Page,
	identificador: string,
	senha: string = SENHA_DEV
): Promise<void> {
	const guardada = senha === SENHA_DEV ? sessoes.get(identificador) : undefined;
	if (guardada) {
		if (await retomarSessao(page, guardada)) return;
		sessoes.delete(identificador);
	}

	await page.goto('/entrar', { waitUntil: 'networkidle' });
	await page
		.locator('input[type="email"], input[name="identificador"], input')
		.first()
		.fill(identificador);
	await page.locator('input[type="password"]').fill(senha);
	await page.locator('button[type="submit"]').click();
	await page.waitForURL(/\/inicio/, { timeout: 15_000 });
	await page.waitForLoadState('networkidle');

	if (process.env.E2E_CONTAR_LOGINS === '1') console.log(`[e2e] login real: ${identificador}`);
	if (senha === SENHA_DEV) sessoes.set(identificador, await page.context().storageState());
}

/**
 * Preenche a entrada que já está aberta, como a pessoa faz. O `entrarComo` abre o `/entrar` limpo e
 * reaproveita a sessão da pessoa entre os aparelhos.
 */
export async function preencherEntrada(page: Page, identificador: string): Promise<void> {
	// Aqui a página chega montada do servidor e só responde quando o código dela carrega. Antes disso,
	// o toque em Entrar mandaria o formulário pelo endereço. No app publicado ela já nasce pronta.
	await page.waitForLoadState('networkidle');
	await page.locator('#identificador').fill(identificador);
	await page.locator('#senha').fill(SENHA_DEV);
	await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

export async function verificarSemOverflow(page: Page, contexto: string): Promise<void> {
	const { scrollWidth, clientWidth } = await page.evaluate(() => ({
		scrollWidth: document.documentElement.scrollWidth,
		clientWidth: document.documentElement.clientWidth
	}));
	expect(
		scrollWidth,
		`Overflow horizontal em ${contexto} (${scrollWidth}px > ${clientWidth}px)`
	).toBeLessThanOrEqual(clientWidth + 1);
}

/**
 * Garante que uma funcionalidade esteja ligada em `/admin` (idempotente).
 */
export async function garantirFlagLigada(page: Page, titulo: RegExp): Promise<void> {
	if (!page.url().includes('/admin')) {
		await page.goto('/admin', { waitUntil: 'networkidle' });
	}
	await page.getByRole('tab', { name: /Funcionalidades/i }).click();
	const interruptor = page.getByRole('switch', { name: titulo });
	await expect(interruptor).toBeVisible();
	if ((await interruptor.getAttribute('aria-checked')) !== 'true') {
		await interruptor.click();
		await expect(interruptor).toHaveAttribute('aria-checked', 'true');
	}
}

/** Data local `dias` à frente, na hora e minuto dados. */
export function daquiADias(dias: number, hora: number, minuto: number): Date {
	const d = new Date();
	d.setDate(d.getDate() + dias);
	d.setHours(hora, minuto, 0, 0);
	return d;
}

/** Valor local de `input[type="datetime-local"]`: AAAA-MM-DDTHH:MM. */
export function valorLocal(d: Date): string {
	const dois = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}T${dois(d.getHours())}:${dois(d.getMinutes())}`;
}

/** Cria um evento pelo formulário (seletores do E2E 02) e para na página dele. */
export async function criarEvento(page: Page, titulo: string, quando: Date): Promise<void> {
	await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
	await page.locator('input[placeholder*="PG de quinta-feira"]').fill(titulo);
	await page.locator('input[type="datetime-local"]').first().fill(valorLocal(quando));
	await page.getByRole('button', { name: /Criar evento/i }).click();
	await page.waitForURL(/\/eventos\/[0-9a-f-]+$/i, { timeout: 15_000 });
	await page.waitForLoadState('networkidle');
}

/** No formulário de evento, o tipo, o término, o público e o resto ficam em "Mais opções". */
export const maisOpcoes = (page: Page) => page.locator('summary', { hasText: 'Mais opções' });

/** O cabeçalho de quem entrou na página, para preparar dados direto pela API. */
export async function autorizacao(page: Page) {
	const token = await page.evaluate(() => localStorage.getItem('eagles_token'));
	return { Authorization: `Bearer ${token}` };
}

/** Cria pela API um encontro que o formulário não faria tão direto, e devolve o identificador. */
export async function criarPelaApi(page: Page, dados: Record<string, unknown>): Promise<string> {
	const headers = await autorizacao(page);
	const { tipos } = await (await page.request.get('/api/eventos/opcoes', { headers })).json();
	const criado = await page.request.post('/api/eventos', {
		headers,
		data: { eventTypeId: tipos[0].id, ...dados }
	});
	expect(criado.ok(), await criado.text()).toBe(true);
	return (await criado.json()).evento.id;
}

/** Os identificadores das pessoas de exemplo, pelo nome. */
export async function idsDe(page: Page, nomes: string[]): Promise<string[]> {
	const headers = await autorizacao(page);
	const { pessoas } = await (await page.request.get('/api/pessoas', { headers })).json();
	return nomes.map((nome) => pessoas.find((p: { nome: string }) => p.nome === nome).id);
}

/** Coloca a pessoa na escala do encontro, nas primeiras funções da equipe, e devolve o nome delas. */
export async function escalarPelaApi(
	page: Page,
	eventoId: string,
	nome: string,
	quantas = 1
): Promise<string[]> {
	const headers = await autorizacao(page);
	const { responsabilidades } = await (
		await page.request.get('/api/responsabilidades', { headers })
	).json();
	const [personId] = await idsDe(page, [nome]);
	const funcoes: Array<{ id: string; nome: string }> = responsabilidades.slice(0, quantas);
	for (const [ordem, { id: responsabilidadeId }] of funcoes.entries()) {
		const criada = await page.request.post('/api/escalas', {
			headers,
			data: { eventoId, responsabilidadeId, personId, ordem }
		});
		expect(criada.ok(), await criada.text()).toBe(true);
	}
	return funcoes.map((f) => f.nome);
}

/**
 * Início para um encontro ser o próximo de todo mundo: antes de qualquer outro já marcado. O que
 * já começou fica na frente até terminar; aqui é sobra de outro teste, e sai. Depois do login de
 * quem lidera, que vê todos.
 */
export async function antesDosOutros(page: Page): Promise<string> {
	const headers = await autorizacao(page);
	for (;;) {
		const { proximoEvento } = await (await page.request.get('/api/inicio', { headers })).json();
		const agora = Date.now();
		const outro = proximoEvento ? new Date(proximoEvento.startsAt).getTime() : Infinity;
		if (outro > agora) {
			return new Date(Math.min(agora + 40 * 60_000, (agora + outro) / 2)).toISOString();
		}
		await cancelarPelaApi(page, proximoEvento.id);
	}
}

/** Cadastra um membro, com telefone e sem e-mail, e devolve o caminho do convite dele. */
export async function convidarPelaApi(
	lider: Page,
	nome: string,
	telefone: string,
	estagio: 'visitante' | 'membro' = 'membro'
) {
	const headers = await autorizacao(lider);
	const criada = await lider.request.post('/api/pessoas', {
		headers,
		data: { nome, telefone, estagio }
	});
	expect(criada.ok(), await criada.text()).toBe(true);
	const { id } = (await criada.json()).pessoa;
	const convite = await lider.request.post(`/api/pessoas/${id}/convite`, { headers, data: {} });
	expect(convite.ok(), await convite.text()).toBe(true);
	return { id, convite: new URL((await convite.json()).url).pathname };
}

/** Cria a senha na tela do convite, que já está aberta, e entra. */
export async function aceitarConvite(tela: Page): Promise<void> {
	await tela.locator('#senha').fill('Primeira senha longa');
	await tela.locator('#confirmacao').fill('Primeira senha longa');
	await tela.getByRole('button', { name: 'Criar meu acesso' }).click();
	await tela.waitForURL(/\/inicio/);
}

/** Na página do encontro, marca a opção de presença pelo texto exato e envia. */
export async function responder(page: Page, rotulo: string): Promise<void> {
	await page
		.locator('label.opcao-label')
		.filter({ has: page.getByText(rotulo, { exact: true }) })
		.click();
	await page.getByRole('button', { name: /Confirmar participação|Atualizar participação/ }).click();
}

/** Cria um emblema da liderança e entrega às pessoas. O app delas mostra na próxima conferência. */
export async function entregarEmblemaPelaApi(
	lider: Page,
	nome: string,
	pessoas: string[],
	motivo: string | null = null
): Promise<string> {
	const headers = await autorizacao(lider);
	const desenho = { simbolo: 'estrela', forma: 'selo', cor: 'roxo' };
	const criado = await lider.request.post('/api/emblemas', {
		headers,
		data: { nome, descricao: 'Vale por um teste.', ...desenho, regra: null, meta: null }
	});
	expect(criado.ok(), await criado.text()).toBe(true);
	const { id } = await criado.json();
	const entregue = await lider.request.post(`/api/emblemas/${id}/pessoas`, {
		headers,
		data: { pessoas: await idsDe(lider, pessoas), motivo }
	});
	expect(entregue.ok(), await entregue.text()).toBe(true);
	return id;
}

/** Faz alguém ser conselheiro de um subgrupo só. */
export async function conselheiroDoSubgrupo(
	lider: Page,
	personId: string,
	subgrupo: string
): Promise<void> {
	const headers = await autorizacao(lider);
	const ler = async (rota: string) => (await lider.request.get(rota, { headers })).json();
	const { papeis } = await ler('/api/admin/papeis');
	const { grupos } = await ler('/api/grupos');
	const atribuido = await lider.request.post('/api/admin/atribuicoes', {
		headers,
		data: {
			personId,
			roleId: papeis.find((p: { key: string }) => p.key === 'conselheiro').id,
			scopeType: 'group',
			scopeId: grupos.find((g: { name: string }) => g.name === subgrupo).id
		}
	});
	expect(atribuido.ok(), await atribuido.text()).toBe(true);
}

/** O aviso de emblema novo que fala deste, sozinho ou com outros. */
export const avisoDoEmblema = (page: Page, nome: string) =>
	page.locator('.avisos').getByRole('group').filter({ hasText: nome });

export async function cancelarPelaApi(page: Page, id: string): Promise<void> {
	const cancelado = await page.request.patch(`/api/eventos/${id}`, {
		headers: await autorizacao(page),
		data: { status: 'cancelled' }
	});
	expect(cancelado.ok()).toBe(true);
}

/** Liga ou desliga as notificações da equipe, que nascem desligadas. */
export async function definirNotificacoes(page: Page, enabled: boolean): Promise<void> {
	const salvo = await page.request.put('/api/admin/flags', {
		headers: await autorizacao(page),
		data: { key: 'notificacoes_ativas', enabled }
	});
	expect(salvo.ok(), await salvo.text()).toBe(true);
}

/**
 * Um aparelho que recebe alertas. O navegador do teste não tem serviço de envio nem o service
 * worker, então a assinatura é simulada e fica guardada no aparelho, como a de verdade.
 */
export async function simularAlertas(aparelho: BrowserContext, nome: string): Promise<void> {
	await aparelho.addInitScript((endpoint) => {
		const CHAVE = 'e2e:assinatura';
		const assinatura = () => {
			const guardada = localStorage.getItem(CHAVE);
			if (!guardada) return null;
			return {
				endpoint,
				options: { applicationServerKey: Uint8Array.from(JSON.parse(guardada)).buffer },
				toJSON: () => ({ endpoint, keys: { p256dh: 'p'.repeat(40), auth: 'a'.repeat(20) } }),
				unsubscribe: async () => {
					localStorage.removeItem(CHAVE);
					return true;
				}
			};
		};
		const registro = {
			pushManager: {
				getSubscription: async () => assinatura(),
				subscribe: async (o: { applicationServerKey: Uint8Array }) => {
					localStorage.setItem(CHAVE, JSON.stringify([...o.applicationServerKey]));
					return assinatura();
				}
			}
		};
		Object.defineProperty(ServiceWorkerContainer.prototype, 'ready', {
			get: () => Promise.resolve(registro)
		});
		Object.defineProperty(ServiceWorkerContainer.prototype, 'getRegistration', {
			value: async () => registro
		});
		Object.defineProperty(Notification, 'permission', {
			get: () => localStorage.getItem('e2e:permissao') ?? 'default'
		});
		Notification.requestPermission = async () => {
			localStorage.setItem('e2e:permissao', 'granted');
			return 'granted';
		};
	}, `https://push.exemplo.test/${nome}`);
}

/** Deixa o sistema pronto para enviar alertas: a chave de envio, que é do Master, e a chave geral. */
export async function configurarAlertas(master: Page): Promise<void> {
	const chaves = await master.request.post('/api/admin/integracoes/push', {
		headers: await autorizacao(master),
		data: { acao: 'gerar' }
	});
	expect(chaves.ok(), await chaves.text()).toBe(true);
	await definirNotificacoes(master, true);
}

/** Os aparelhos em que a pessoa da página recebe alertas, pelo nome dado em `simularAlertas`. */
export async function aparelhosComAlertas(page: Page): Promise<string[]> {
	const status = await page.request.get('/api/notificacoes/push', {
		headers: await autorizacao(page)
	});
	expect(status.ok(), await status.text()).toBe(true);
	const { assinaturas } = await status.json();
	return assinaturas.map((a: { endpoint: string }) => a.endpoint.split('/').pop()).sort();
}

/** O navegador avisa que dá para instalar o app. `resposta`: o que a pessoa toca na pergunta dele. */
export async function convidarAInstalar(
	page: Page,
	resposta: 'accepted' | 'dismissed'
): Promise<void> {
	await page.evaluate((outcome) => {
		const convite = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
			prompt: async () => {
				const vezes = Number(sessionStorage.getItem('e2e:instalar')) + 1;
				sessionStorage.setItem('e2e:instalar', String(vezes));
			},
			userChoice: Promise.resolve({ outcome })
		});
		window.dispatchEvent(convite);
	}, resposta);
}

/** Quantas vezes o navegador perguntou se a pessoa quer instalar. */
export function perguntasDeInstalar(page: Page): Promise<number> {
	return page.evaluate(() => Number(sessionStorage.getItem('e2e:instalar')));
}

/** Envia pela API uma imagem (do troféu ou a foto de um papel) e devolve o id do arquivo. */
export async function enviarImagemPelaApi(
	page: Page,
	scope: 'trofeu_foto' | 'trofeu_arte' | 'comprovante' | 'consentimento'
): Promise<string> {
	const png = await pngDeTeste();
	const enviada = await page.request.post('/api/arquivos', {
		headers: await autorizacao(page),
		data: { scope, filename: 'imagem.png', dataBase64: png.toString('base64') }
	});
	expect(enviada.ok()).toBe(true);
	return (await enviada.json()).arquivo.id;
}

/** Envia pela API uma foto aos momentos do encontro e espera ela ficar pronta. */
export async function enviarFotoPelaApi(page: Page, eventoId: string, foto: Buffer): Promise<void> {
	const headers = await autorizacao(page);
	const midias = `/api/eventos/${eventoId}/midias`;
	const criada = await page.request.post(midias, {
		headers,
		data: { tipo: 'foto', bytes: foto.byteLength }
	});
	expect(criada.ok(), await criada.text()).toBe(true);
	const { id } = await criada.json();
	const parte = await page.request.put(`${midias}/${id}/partes/0`, { headers, data: foto });
	expect(parte.ok(), await parte.text()).toBe(true);
	const concluida = await page.request.post(`${midias}/${id}/concluir`, { headers });
	expect(concluida.ok(), await concluida.text()).toBe(true);
	await expect
		.poll(async () => {
			const { itens } = await (await page.request.get(midias, { headers })).json();
			return itens.find((m: { id: string }) => m.id === id)?.situacao;
		})
		.toBe('pronta');
}

/** A imagem chegou de verdade (link assinado, CSP e serviço de mídias funcionando). */
export async function esperarImagemCarregada(imagem: Locator): Promise<void> {
	// As miniaturas têm loading="lazy": o Chromium só as busca a até 1250 px da tela,
	// e a grade dos Momentos fica perto desse limite (em 14/12/2026, medida a 1251 px).
	// Quem usa rola até lá; o teste também.
	await imagem.scrollIntoViewIfNeeded();
	await expect.poll(() => larguraCarregada(imagem), { timeout: 15_000 }).toBeGreaterThan(0);
}

/** A largura da imagem que chegou, ou 0. Não mexe na rolagem. */
export const larguraCarregada = (imagem: Locator) =>
	imagem.evaluate((i: HTMLImageElement) => (i.complete ? i.naturalWidth : 0));

/** Uma imagem PNG pequena, de uma cor só, para os envios de foto. */
export function pngDeTeste() {
	return sharp({ create: { width: 300, height: 300, channels: 3, background: '#335577' } })
		.png()
		.toBuffer();
}

/** O navegador passa a bloquear as abas da página, como faz quando o arquivo demora a chegar. */
export async function bloquearAbas(page: Page): Promise<void> {
	await page.evaluate(() => {
		window.open = () => null;
	});
}

/**
 * O botão abre o arquivo em outra aba; se o navegador bloqueia a aba, baixa; sem conexão, avisa.
 * `nome` é o que o arquivo é ("comprovante"). Pede `test.use({ serviceWorkers: 'block' })`: com o
 * service worker no meio, o `page.route` não vê o pedido.
 */
export async function abreOuAvisa(page: Page, botao: Locator, nome: string): Promise<void> {
	const outraAba = page.context().waitForEvent('page');
	await botao.click();
	const aba = await outraAba;
	await aba.waitForURL(/^blob:/);
	await aba.close();

	await bloquearAbas(page);
	const baixado = page.waitForEvent('download');
	await botao.click();
	expect((await baixado).suggestedFilename()).toBe(`${nome}.png`);

	const arquivos = '**/api/arquivos/*';
	await page.route(arquivos, (rota) => rota.abort());
	await botao.click();
	await expect(page.getByText(`Sem conexão. Não foi possível abrir o ${nome}.`)).toBeVisible();
	await page.unroute(arquivos);
}

/** Toca até a cerimônia anunciar `texto` (o anúncio para leitor de tela, que toda etapa tem). */
export async function avancarAte(page: Page, texto: string | RegExp): Promise<void> {
	const anuncio = page.locator('p.anuncio');
	await tocarAte(page, () => expect(anuncio).toHaveText(texto, { timeout: 300 }));
}

/** Toca até a última etapa da cerimônia, a que mostra o botão de publicar. */
export async function avancarAteOFim(page: Page): Promise<void> {
	const publicar = page.getByRole('button', { name: 'Publicar resultados' });
	await tocarAte(page, () => expect(publicar).toBeVisible({ timeout: 300 }));
}

/**
 * Cada etapa segura o toque enquanto entra, e por mais tempo numa máquina lenta: por isso o limite é
 * de tempo, não de toques. Volta com a etapa já desenhada.
 */
async function tocarAte(page: Page, chegou: () => Promise<void>): Promise<void> {
	let tocar = false;
	await expect(async () => {
		if (tocar) await page.keyboard.press('ArrowRight');
		tocar = true;
		await chegou();
	}).toPass({ timeout: 30_000, intervals: [0] });
	await page.evaluate(
		() =>
			new Promise<void>((pronto) => {
				requestAnimationFrame(() => requestAnimationFrame(() => pronto()));
			})
	);
}
