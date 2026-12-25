import type { NomeIcone } from '$ui/Icone.svelte';
import type { TomModulo } from '$lib/navegacao';
import { NOME_DO_ASSISTENTE } from '$shared/assistente';

/**
 * Roteiro dinâmico do Tour Guiado do Eagles App.
 *
 * - Filtra rigorosamente cada módulo e aba pelas mesmas permissões de `navegacao.ts`:
 *   o usuário só visita aquilo a que realmente tem acesso.
 * - Adapta navegação, seletores, dicas e abertura de gaveta conforme a plataforma
 *   (`mobile` < 960 px vs `desktop` ≥ 960 px).
 */

export type PlataformaTour = 'mobile' | 'desktop';

export type AcaoAbaTour = {
	tipo: 'aba' | 'segmento';
	valor: string;
};

export type LadoCartao = 'direita' | 'baixo' | 'cima' | 'esquerda' | 'centro';

export type PassoTour = {
	id: string;
	capitulo: string;
	titulo: string;
	descricao: string;
	dica?: string;
	icone: NomeIcone;
	tom: TomModulo;
	rota: string;
	seletores: string[];
	clicarAba?: AcaoAbaTour;
	/** No celular, controla se a gaveta do Menu de módulos deve abrir nesta etapa. */
	menuMovelAberto?: boolean;
	ladoDesktop?: LadoCartao;
	ladoMovel?: 'cima' | 'baixo';
};

export type RetanguloAlvo = {
	left: number;
	top: number;
	width: number;
	height: number;
};

export type PosicaoCartao = {
	left: number;
	top: number;
	lado: LadoCartao;
};

const tem = (permissoes: readonly string[], ...chaves: string[]) =>
	chaves.some((c) => permissoes.includes(c));

export function detectarPlataforma(largura: number): PlataformaTour {
	return largura >= 960 ? 'desktop' : 'mobile';
}

/** O tour de quem está chegando: a tela inicial, o menu, os encontros e o que é da pessoa. */
const PARADAS_DO_CURTO = [
	'inicio-painel',
	'nav-desktop-menu',
	'nav-mobile-gaveta',
	'eventos-lista',
	'notificacoes',
	'perfil-fim'
];

export function montarRoteiroTour(
	permissoes: readonly string[],
	plataforma: PlataformaTour,
	{ curto = false }: { curto?: boolean } = {}
): PassoTour[] {
	const passos: PassoTour[] = [];
	const ehDesktop = plataforma === 'desktop';
	const ehLiderOuConselheiro = tem(
		permissoes,
		'person.create',
		'person.invite',
		'attendance.report',
		'finance.view_all',
		'rbac.manage'
	);

	// ---- 1. Boas-vindas e painel inicial ---------------------------------------------------
	passos.push({
		id: 'inicio-painel',
		capitulo: 'Início',
		titulo: 'Sua central dos Eagles',
		descricao: ehLiderOuConselheiro
			? 'Aqui você começa o dia com os indicadores da equipe, pendências importantes, próximo encontro e atalhos rápidos no topo.'
			: 'Aqui você acompanha o próximo encontro para confirmar presença em um toque, suas responsabilidades e os últimos avisos.',
		dica: ehDesktop
			? 'Você pode avançar ou voltar no tour com as setas ← e → do teclado.'
			: 'Toque em Próximo para avançar ou abra o roteiro para pular direto para um módulo.',
		icone: 'inicio',
		tom: 'inicio',
		rota: '/inicio',
		seletores: ['.saudacao.titulo', 'main.conteudo'],
		ladoDesktop: 'baixo'
	});

	// ---- 2. Navegação adaptada à plataforma ------------------------------------------------
	if (ehDesktop) {
		passos.push({
			id: 'nav-desktop-menu',
			capitulo: 'Navegação',
			titulo: 'Menu lateral inteligente',
			descricao:
				'Todos os seus módulos ficam organizados por cor e seção. Quando houver escalas, despesas ou sugestões pendentes, um selo aparece ao lado do módulo.',
			dica: 'Pressione a tecla [ a qualquer momento para recolher ou expandir o menu lateral.',
			icone: 'painel',
			tom: 'inicio',
			rota: '/inicio',
			seletores: ['aside.lateral nav#menu-principal', 'aside.lateral'],
			ladoDesktop: 'direita'
		});
		passos.push({
			id: 'nav-desktop-busca',
			capitulo: 'Navegação',
			titulo: 'Busca rápida e aparência',
			descricao:
				'Use a barra "Ir para…" para saltar instantaneamente para qualquer tela, ação rápida ou trocar o tema claro/escuro sem tirar as mãos do teclado.',
			dica: 'Atalho rápido: Ctrl+K (Windows/Linux) ou ⌘K (Mac).',
			icone: 'busca',
			tom: 'neutro',
			rota: '/inicio',
			seletores: ['aside.lateral .gatilho-busca', 'aside.lateral .topo'],
			ladoDesktop: 'direita'
		});
	} else {
		passos.push({
			id: 'nav-mobile-barra',
			capitulo: 'Navegação',
			titulo: 'Barra inferior de acesso rápido',
			descricao:
				'No celular, os principais módulos do dia a dia ficam ao alcance do polegar na barra inferior, com o indicador colorido acompanhando onde você está.',
			dica: 'O topo da tela reúne o alternador de tema, o sino de notificações e seu perfil.',
			icone: 'grade',
			tom: 'inicio',
			rota: '/inicio',
			seletores: ['nav.barra-inferior', 'header.topo-movel'],
			ladoDesktop: 'cima',
			ladoMovel: 'cima'
		});
		passos.push({
			id: 'nav-mobile-gaveta',
			capitulo: 'Navegação',
			titulo: 'Menu completo de módulos',
			descricao:
				'Ao tocar em Menu, esta gaveta abre com todos os módulos liberados para o seu acesso, as telas visitadas recentemente e a escolha de tema.',
			dica: 'Você pode arrastar a gaveta para baixo a qualquer momento para fechá-la.',
			icone: 'grade',
			tom: 'inicio',
			rota: '/inicio',
			seletores: ['.mapa .grade', '.mapa'],
			menuMovelAberto: true,
			ladoMovel: 'cima'
		});
	}

	// ---- 3. Módulos do Dia a Dia -----------------------------------------------------------
	if (tem(permissoes, 'event.view')) {
		const podeGerenciarEventos = tem(permissoes, 'event.manage');
		passos.push({
			id: 'eventos-lista',
			capitulo: 'Eventos',
			titulo: 'Agenda de encontros e PGs',
			descricao: podeGerenciarEventos
				? 'Veja todos os encontros, crie novos PGs ou eventos especiais, acompanhe confirmações e faça a chamada direto da tela do evento.'
				: 'Confira os próximos encontros, PGs e atividades da equipe e confirme sua presença com um toque.',
			icone: 'eventos',
			tom: 'eventos',
			rota: '/eventos',
			seletores: ['main.conteudo .cabecalho-tela', 'main.conteudo'],
			clicarAba: { tipo: 'segmento', valor: 'lista' },
			ladoDesktop: 'baixo'
		});
		passos.push({
			id: 'eventos-calendario',
			capitulo: 'Eventos',
			titulo: 'Visão em calendário mensal',
			descricao:
				'Dentro de Eventos, alterne entre Lista, Mês e Semana. O calendário traz os encontros, os aniversariantes e os feriados do ano.',
			icone: 'calendario',
			tom: 'eventos',
			rota: '/eventos',
			seletores: ['main.conteudo .segmentos', 'main.conteudo .cabecalho-tela', 'main.conteudo'],
			clicarAba: { tipo: 'segmento', valor: 'mes' },
			ladoDesktop: 'baixo'
		});
	}

	if (tem(permissoes, 'group.view')) {
		passos.push({
			id: 'grupos',
			capitulo: 'Subgrupos',
			titulo: 'Subgrupos dos Eagles',
			descricao:
				'Acompanhe a organização dos subgrupos, quem faz parte de cada equipe e os encontros vinculados.',
			icone: 'grupos',
			tom: 'grupos',
			rota: '/grupos',
			seletores: ['main.conteudo .cabecalho-tela', 'main.conteudo'],
			ladoDesktop: 'baixo'
		});
	}

	if (tem(permissoes, 'responsibility.view')) {
		passos.push({
			id: 'escalas-minhas',
			capitulo: 'Escalas',
			titulo: 'Suas escalas de serviço',
			descricao:
				'Na aba Minhas você vê em quais encontros está na escala e diz, num toque, se pode ou não pode.',
			icone: 'escalas',
			tom: 'escalas',
			rota: '/responsabilidades',
			seletores: [
				'main.conteudo [role="tablist"]',
				'main.conteudo .cabecalho-tela',
				'main.conteudo'
			],
			clicarAba: { tipo: 'aba', valor: 'minhas' },
			ladoDesktop: 'baixo'
		});
		passos.push({
			id: 'escalas-encontro',
			capitulo: 'Escalas',
			titulo: 'Escala completa por encontro',
			descricao: tem(permissoes, 'responsibility.manage')
				? 'Trocando para Escala por encontro, você organiza quem serve em cada função, gera propostas equilibradas e faz trocas de substituto.'
				: 'Na aba Escala por encontro você acompanha quem serve em cada função nos próximos encontros.',
			icone: 'escalas',
			tom: 'escalas',
			rota: '/responsabilidades',
			seletores: ['main.conteudo [role="tablist"]', 'main.conteudo'],
			clicarAba: { tipo: 'aba', valor: 'escala' },
			ladoDesktop: 'baixo'
		});
		passos.push({
			id: 'tarefas',
			capitulo: 'Tarefas',
			titulo: 'Tarefas e combinados',
			descricao:
				'Acompanhe os combinados das reuniões, prazos e responsáveis usando os filtros no topo da tela.',
			icone: 'tarefas',
			tom: 'tarefas',
			rota: '/tarefas',
			seletores: ['main.conteudo .segmentos', 'main.conteudo .cabecalho-tela', 'main.conteudo'],
			ladoDesktop: 'baixo'
		});
	}

	// Comunicação (sempre liberado)
	const podeCriarAviso = tem(
		permissoes,
		'announcement.create',
		'announcement.publish',
		'template.manage'
	);
	passos.push({
		id: 'comunicacao-avisos',
		capitulo: 'Avisos',
		titulo: 'Mural oficial de avisos',
		descricao: podeCriarAviso
			? 'Publique avisos para toda a equipe, subgrupos ou papéis específicos, com disparo integrado para o WhatsApp.'
			: 'Fique por dentro de todos os avisos oficiais e recados importantes enviados pela equipe.',
		icone: 'comunicacao',
		tom: 'comunicacao',
		rota: '/comunicacao',
		seletores: ['main.conteudo [role="tablist"]', 'main.conteudo .cabecalho-tela', 'main.conteudo'],
		clicarAba: { tipo: 'aba', valor: 'avisos' },
		ladoDesktop: 'baixo'
	});
	passos.push({
		id: 'comunicacao-aba-extra',
		capitulo: 'Avisos',
		titulo: podeCriarAviso ? 'Modelos prontos para WhatsApp' : 'Preferências de comunicação',
		descricao: podeCriarAviso
			? 'Na aba Modelos e WhatsApp você gera mensagens padronizadas com os dados dos encontros em segundos.'
			: 'Na aba Preferências você escolhe como prefere receber avisos e lembretes da equipe.',
		icone: 'comunicacao',
		tom: 'comunicacao',
		rota: '/comunicacao',
		seletores: ['main.conteudo [role="tablist"]', 'main.conteudo'],
		clicarAba: { tipo: 'aba', valor: podeCriarAviso ? 'modelos' : 'preferencias' },
		ladoDesktop: 'baixo'
	});

	if (tem(permissoes, 'person.view')) {
		passos.push({
			id: 'draft-times',
			capitulo: 'Draft',
			titulo: 'Em que time você caiu',
			descricao:
				'Quando a liderança guarda um Draft, a revelação espera por você aqui: as cartas viram uma a uma até chegar na sua.',
			icone: 'draft',
			tom: 'draft',
			rota: '/draft',
			seletores: [
				'main.conteudo [role="tablist"]',
				'main.conteudo .cabecalho-tela',
				'main.conteudo'
			],
			clicarAba: { tipo: 'aba', valor: 'times' },
			ladoDesktop: 'baixo'
		});
		passos.push({
			id: 'draft-elenco',
			capitulo: 'Draft',
			titulo: 'A equipe em cartas',
			descricao:
				'Cada pessoa é uma carta, e o naipe mostra no que ela é boa: físico, bíblico, mental, coordenação ou coringa. Toque para virar e ver as notas.',
			icone: 'draft',
			tom: 'draft',
			rota: '/draft',
			seletores: ['main.conteudo .naipes', 'main.conteudo [role="tablist"]', 'main.conteudo'],
			clicarAba: { tipo: 'aba', valor: 'elenco' },
			ladoDesktop: 'baixo'
		});
		passos.push({
			id: 'draft-montar',
			capitulo: 'Draft',
			titulo: 'Montar times parelhos',
			descricao:
				'Em Montar, o app divide quem joga em times equilibrados. Toque em alguém para mudar de time e veja o equilíbrio na hora.',
			icone: 'draft',
			tom: 'draft',
			rota: '/draft',
			seletores: ['main.conteudo [role="tablist"]', 'main.conteudo'],
			clicarAba: { tipo: 'aba', valor: 'montar' },
			ladoDesktop: 'baixo'
		});
		passos.push({
			id: 'aniversariantes',
			capitulo: 'Aniversariantes',
			titulo: 'O mês em rostos',
			descricao:
				'O calendário mostra a foto de cada um no dia da festa: toque num dia para achar a pessoa. No dia do aniversário, sopre as velas do bolo.',
			icone: 'bolo',
			tom: 'calendario',
			rota: '/aniversariantes',
			seletores: ['main.conteudo .calendario', 'main.conteudo .cabecalho-tela', 'main.conteudo'],
			ladoDesktop: 'baixo'
		});
	}

	if (tem(permissoes, 'hall.view')) {
		const podeGerenciarHall = tem(permissoes, 'hall.manage');
		passos.push({
			id: 'hall-trofeus',
			capitulo: 'Hall da Fama',
			titulo: 'Estante de Troféus',
			descricao:
				'Explore a estante iluminada com as conquistas dos Eagles por ano. Toque em qualquer troféu para inspecionar em 3D e abrir as fotos do evento.',
			icone: 'trofeu',
			tom: 'hall',
			rota: '/hall-da-fama',
			seletores: [
				'main.conteudo .estante',
				'main.conteudo [role="tablist"]',
				'main.conteudo .cabecalho-tela'
			],
			clicarAba: { tipo: 'aba', valor: 'trofeus' },
			ladoDesktop: 'baixo'
		});
		passos.push({
			id: 'hall-awards',
			capitulo: 'Hall da Fama',
			titulo: 'Eagles Awards',
			descricao: podeGerenciarHall
				? 'Na aba Eagles Awards ficam os cards dos vencedores de cada ano — e no botão de gestão você prepara a cerimônia ao vivo com águias temáticas e áudios personalizados.'
				: 'Na aba Eagles Awards você confere os cards colecionáveis dos vencedores e vira cada cartão para ver todos os indicados.',
			icone: 'trofeu',
			tom: 'hall',
			rota: '/hall-da-fama',
			seletores: [
				'main.conteudo .resultados',
				'main.conteudo [role="tablist"]',
				'main.conteudo .cabecalho-tela'
			],
			clicarAba: { tipo: 'aba', valor: 'premios' },
			ladoDesktop: 'baixo'
		});
		passos.push({
			id: 'hall-lideres',
			capitulo: 'Hall da Fama',
			titulo: 'Hall dos Líderes',
			descricao: podeGerenciarHall
				? 'Na aba Líderes, o mural mostra quem lidera hoje e quem já liderou. Os mandatos do app entram sozinhos, e você acrescenta quem veio antes, com foto, período e história.'
				: 'Na aba Líderes, o mural mostra quem lidera hoje e quem já liderou. Toque em um retrato para ver de perto e percorrer a história da equipe.',
			icone: 'lideranca',
			tom: 'hall',
			rota: '/hall-da-fama',
			seletores: [
				'main.conteudo [data-mural]',
				'main.conteudo [role="tablist"]',
				'main.conteudo .cabecalho-tela'
			],
			clicarAba: { tipo: 'aba', valor: 'lideres' },
			ladoDesktop: 'baixo'
		});
	}

	// ---- 4. Cuidar (gestão / acompanhamento) -----------------------------------------------
	if (tem(permissoes, 'person.create', 'person.invite')) {
		passos.push({
			id: 'pessoas',
			capitulo: 'Pessoas',
			titulo: 'Cadastro e convites',
			descricao:
				'Gerencie fichas completas, envie convites de acesso pelo WhatsApp, acompanhe novos cadastros pelo link e atualize estágios da jornada.',
			icone: 'pessoas',
			tom: 'pessoas',
			rota: '/pessoas',
			seletores: ['main.conteudo .cabecalho-tela', 'main.conteudo'],
			ladoDesktop: 'baixo'
		});
	}

	if (tem(permissoes, 'attendance.report')) {
		passos.push({
			id: 'frequencia',
			capitulo: 'Frequência',
			titulo: 'Acompanhamento de frequência',
			descricao:
				'Analise a presença nos encontros por período, identifique tendências e veja rapidamente quem precisa de uma mensagem de cuidado.',
			icone: 'frequencia',
			tom: 'frequencia',
			rota: '/frequencia',
			seletores: ['main.conteudo .segmentos', 'main.conteudo .cabecalho-tela', 'main.conteudo'],
			ladoDesktop: 'baixo'
		});
	}

	if (tem(permissoes, 'emblem.manage')) {
		passos.push({
			id: 'emblemas',
			capitulo: 'Emblemas',
			titulo: 'Reconhecer quem faz',
			descricao:
				'O app entrega uns sozinho, pela regra de cada um; os outros é a liderança que entrega, com o motivo. Toque em um para ver quem já tem.',
			icone: 'emblema',
			tom: 'emblemas',
			rota: '/emblemas',
			seletores: ['main.conteudo .cabecalho-tela', 'main.conteudo'],
			ladoDesktop: 'baixo'
		});
	}

	if (tem(permissoes, 'finance.view_all', 'finance.view_group', 'finance.view_own')) {
		const veEquipe = tem(permissoes, 'finance.view_all', 'finance.view_group');
		passos.push({
			id: 'financeiro',
			capitulo: 'Financeiro',
			titulo: veEquipe ? 'Painel financeiro da equipe' : 'Suas contribuições',
			descricao: veEquipe
				? 'Acompanhe o saldo em caixa, contribuições mensais, aprovações pendentes, eventos pagos e lançamentos com comprovante.'
				: 'Consulte a situação das suas contribuições mensais e o histórico dos seus lançamentos confirmados.',
			icone: 'financeiro',
			tom: 'financeiro',
			rota: '/financeiro',
			seletores: ['main.conteudo .cabecalho-tela', 'main.conteudo'],
			ladoDesktop: 'baixo'
		});
	}

	if (tem(permissoes, 'ai.use_basic', 'ai.use_analytics', 'ai.use_finance')) {
		passos.push({
			id: 'assistente',
			capitulo: NOME_DO_ASSISTENTE,
			titulo: `${NOME_DO_ASSISTENTE}, assistente dos Eagles`,
			descricao:
				'Pergunte sobre a agenda, a sua escala, o app ou a Bíblia, ou peça: “confirma que eu vou”. Ele preenche, e só o seu toque grava. O botão no canto abre a conversa sem sair de onde você está.',
			icone: 'assistente',
			tom: 'assistente',
			rota: '/assistente',
			seletores: ['main.conteudo .cabecalho-tela', 'main.conteudo'],
			ladoDesktop: 'baixo'
		});
	}

	// ---- 5. Administrar (somente liderança / master) ---------------------------------------
	if (tem(permissoes, 'rbac.manage')) {
		passos.push({
			id: 'lideranca',
			capitulo: 'Liderança',
			titulo: 'Líderes e mandatos',
			descricao:
				'Visualize os mandatos ativos da liderança, renovações e histórico oficial de nomeações da equipe.',
			icone: 'lideranca',
			tom: 'lideranca',
			rota: '/lideranca',
			seletores: ['main.conteudo .cabecalho-tela', 'main.conteudo'],
			ladoDesktop: 'baixo'
		});
	}

	if (tem(permissoes, 'settings.manage', 'rbac.manage', 'account.manage', 'audit.view')) {
		const abaPrincipalAdmin = tem(permissoes, 'account.manage')
			? 'contas'
			: tem(permissoes, 'settings.manage')
				? 'flags'
				: tem(permissoes, 'rbac.manage')
					? 'rbac'
					: 'auditoria';
		passos.push({
			id: 'admin-central',
			capitulo: 'Administração',
			titulo: 'Central de administração',
			descricao:
				'Configure funcionalidades do sistema, suporte a contas, estágios da jornada, papéis e permissões e o registro de auditoria.',
			icone: 'admin',
			tom: 'neutro',
			rota: '/admin',
			seletores: [
				'main.conteudo [role="tablist"]',
				'main.conteudo .cabecalho-tela',
				'main.conteudo'
			],
			clicarAba: { tipo: 'aba', valor: abaPrincipalAdmin },
			ladoDesktop: 'baixo'
		});

		const segundaAbaAdmin =
			abaPrincipalAdmin !== 'rbac' && tem(permissoes, 'rbac.manage')
				? {
						valor: 'rbac',
						titulo: 'Papéis e permissões',
						desc: 'Ajuste papéis como Conselheiro e controle exatamente o que cada função enxerga no app.'
					}
				: abaPrincipalAdmin !== 'auditoria' && tem(permissoes, 'audit.view')
					? {
							valor: 'auditoria',
							titulo: 'Trilha de auditoria',
							desc: 'Acompanhe o histórico protegido das principais alterações feitas no sistema.'
						}
					: null;

		if (segundaAbaAdmin) {
			passos.push({
				id: `admin-${segundaAbaAdmin.valor}`,
				capitulo: 'Administração',
				titulo: segundaAbaAdmin.titulo,
				descricao: segundaAbaAdmin.desc,
				icone: 'admin',
				tom: 'neutro',
				rota: '/admin',
				seletores: ['main.conteudo [role="tablist"]', 'main.conteudo'],
				clicarAba: { tipo: 'aba', valor: segundaAbaAdmin.valor },
				ladoDesktop: 'baixo'
			});
		}
	}

	// ---- 6. Notificações e Perfil (todos os usuários) --------------------------------------
	passos.push({
		id: 'notificacoes',
		capitulo: 'Sua conta',
		titulo: 'Central de notificações',
		descricao:
			'Todos os lembretes de encontros, avisos e escalas ficam reunidos aqui. Para receber também com o app fechado, ative os alertas neste aparelho.',
		icone: 'sino',
		tom: 'inicio',
		rota: '/notificacoes',
		seletores: ['main.conteudo [role="tablist"]', 'main.conteudo .cabecalho-tela', 'main.conteudo'],
		ladoDesktop: 'baixo'
	});

	passos.push({
		id: 'perfil-fim',
		capitulo: 'Sua conta',
		titulo: 'Seu perfil e cartão Eagles',
		descricao:
			'Aqui ficam sua carta de jogador com selos e cargos, os emblemas que você ganhar, sua foto, seus dados de contato e o controle de senha e aparelhos conectados. Tudo pronto para usar o app!',
		dica: curto
			? `O tour completo, com todos os módulos, fica ${ehDesktop ? 'no rodapé do menu lateral' : 'em Menu → Tour guiado'}.`
			: ehDesktop
				? 'Você pode refazer este tour quando quiser pelo rodapé do menu lateral ou no Ctrl+K.'
				: 'Você pode refazer este tour quando quiser tocando em Menu → Tour guiado.',
		icone: 'perfil',
		tom: 'inicio',
		rota: '/perfil',
		seletores: ['main.conteudo .perfil-visual', 'main.conteudo .cabecalho-tela', 'main.conteudo'],
		ladoDesktop: 'baixo'
	});

	return curto ? passos.filter((p) => PARADAS_DO_CURTO.includes(p.id)) : passos;
}

/**
 * Calcula a posição ideal do cartão flutuante do tour garantindo que nunca saia
 * da viewport e não cubra o alvo destacado.
 */
export function calcularPosicaoCartao(params: {
	alvo: RetanguloAlvo | null;
	vw: number;
	vh: number;
	cartaoW: number;
	cartaoH: number;
	plataforma: PlataformaTour;
	preferencia?: LadoCartao;
	preferenciaMovel?: 'cima' | 'baixo';
}): PosicaoCartao {
	const {
		alvo,
		vw,
		vh,
		cartaoW,
		cartaoH,
		plataforma,
		preferencia = 'baixo',
		preferenciaMovel
	} = params;
	const margem = 14;
	const folga = 16;

	const limitarX = (x: number) => Math.max(margem, Math.min(vw - cartaoW - margem, x));
	const limitarY = (y: number) => Math.max(margem, Math.min(vh - cartaoH - margem, y));

	// No celular: cartão ancorado embaixo ou em cima (o oposto de onde o alvo está).
	if (plataforma === 'mobile') {
		const left = limitarX((vw - cartaoW) / 2);
		if (preferenciaMovel === 'cima') {
			return { left, top: limitarY(margem + 8), lado: 'cima' };
		}
		if (preferenciaMovel === 'baixo') {
			return { left, top: limitarY(vh - cartaoH - margem), lado: 'baixo' };
		}
		if (!alvo) {
			return { left, top: limitarY(vh - cartaoH - margem), lado: 'centro' };
		}
		const centroAlvoY = alvo.top + alvo.height / 2;
		const alvoEmbaixo = centroAlvoY > vh * 0.52;
		if (alvoEmbaixo) {
			return { left, top: limitarY(margem + 8), lado: 'cima' };
		}
		return { left, top: limitarY(vh - cartaoH - margem), lado: 'baixo' };
	}

	// No desktop: posiciona ao lado/abaixo/acima do alvo, escolhendo o primeiro lado que cabe.
	if (!alvo) {
		return {
			left: limitarX((vw - cartaoW) / 2),
			top: limitarY((vh - cartaoH) / 2),
			lado: 'centro'
		};
	}

	const ordem: LadoCartao[] =
		preferencia === 'direita'
			? ['direita', 'baixo', 'cima', 'esquerda']
			: preferencia === 'esquerda'
				? ['esquerda', 'baixo', 'cima', 'direita']
				: preferencia === 'cima'
					? ['cima', 'baixo', 'direita', 'esquerda']
					: ['baixo', 'cima', 'direita', 'esquerda'];

	for (const lado of ordem) {
		if (lado === 'direita' && alvo.left + alvo.width + folga + cartaoW + margem <= vw) {
			return {
				left: alvo.left + alvo.width + folga,
				top: limitarY(alvo.top + Math.min(24, alvo.height / 4)),
				lado
			};
		}
		if (lado === 'esquerda' && alvo.left - folga - cartaoW >= margem) {
			return {
				left: alvo.left - folga - cartaoW,
				top: limitarY(alvo.top + Math.min(24, alvo.height / 4)),
				lado
			};
		}
		if (lado === 'baixo' && alvo.top + alvo.height + folga + cartaoH + margem <= vh) {
			return {
				left: limitarX(alvo.left + alvo.width / 2 - cartaoW / 2),
				top: alvo.top + alvo.height + folga,
				lado
			};
		}
		if (lado === 'cima' && alvo.top - folga - cartaoH >= margem) {
			return {
				left: limitarX(alvo.left + alvo.width / 2 - cartaoW / 2),
				top: alvo.top - folga - cartaoH,
				lado
			};
		}
	}

	// Fallback seguro: canto inferior direito no desktop.
	return {
		left: limitarX(vw - cartaoW - 24),
		top: limitarY(vh - cartaoH - 24),
		lado: 'centro'
	};
}
