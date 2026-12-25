import type { ModuloEscrito } from './tipos';

export const INICIO: ModuloEscrito = {
	id: 'inicio',
	href: '/inicio',
	serve:
		'É a primeira tela que abre. Mostra o próximo encontro, o que espera por você e os atalhos do dia.',
	pode: [
		'Ver o próximo encontro e responder se você vai',
		{ se: 'responsibility.view', texto: 'Dizer se pode cumprir a função que está com você' },
		{
			se: 'finance.view_own',
			seNao: 'attendance.report',
			texto: 'Ver o resumo do seu subgrupo, da sua frequência e das suas contribuições'
		},
		{
			se: 'attendance.report',
			texto: 'Acompanhar os números da equipe e resolver as pendências'
		},
		'Refazer este tour quando quiser'
	],
	telas: [
		{
			id: 'inicio.tela',
			nome: 'Início',
			resumo: 'O dia da equipe em uma tela só.',
			rota: '/inicio',
			botoes: [
				{
					id: 'inicio.novo-encontro',
					se: 'event.manage',
					nome: 'Novo encontro',
					faz: 'Abre o cadastro de um PG, jogo ou qualquer encontro. Ao criar, ele entra na agenda das pessoas que você escolher.'
				},
				{
					id: 'inicio.hall',
					se: 'hall.view',
					nome: 'Hall da Fama',
					dentro: 'main',
					faz: 'Atalho para os troféus da equipe, os premiados do Eagles Awards e o mural dos líderes.'
				},
				{
					id: 'inicio.ver-agenda',
					seNao: ['event.manage', 'hall.view'],
					nome: 'Ver agenda',
					faz: 'Abre a agenda com todos os encontros que são para você.'
				},
				{
					id: 'inicio.tour',
					nome: 'Tour',
					alvo: '.atalho-hero[aria-label*="guiado"]',
					rotulos: ['Fazer tour', 'Tour'],
					faz: 'Abre este tour de novo. Ele lembra o que você já viu e deixa continuar de onde parou.'
				},
				{
					id: 'inicio.numeros',
					se: 'attendance.report',
					nome: 'Números da equipe',
					alvo: '.indicadores',
					faz: [
						{
							se: 'finance.view_all',
							texto:
								'Frequência nos PGs, pessoas novas, subgrupos e saldo em caixa. Toque em um número para abrir o módulo de onde ele vem.'
						},
						{
							texto:
								'Frequência nos PGs, pessoas novas e subgrupos. Toque em um número para abrir o módulo de onde ele vem.'
						}
					]
				},
				{
					id: 'inicio.proximo',
					nome: 'Próximo encontro',
					alvo: '.destaque.ingresso',
					faz: 'O dia, a hora e o lugar do próximo encontro que é para você, e quanto falta para ele começar.',
					quando: 'Aparece quando há um encontro marcado.'
				},
				{
					id: 'inicio.resposta',
					nome: 'Vou e Não vou',
					rotulos: ['Vou', 'Não vou', 'Escolher resposta', 'Mudar resposta'],
					dentro: '.destaque',
					faz: 'Respondem em um toque, sem sair daqui. Depois, "Mudar resposta" troca o que você disse até o encontro terminar.',
					quando: 'Aparece quando o próximo encontro pede confirmação.'
				},
				{
					id: 'inicio.posso',
					se: 'responsibility.view',
					nome: 'Posso e Não posso',
					rotulos: ['Posso', 'Não posso'],
					dentro: '.destaque',
					faz: 'Dizem se você pode cumprir a função que está com você. Se não puder, dá para contar o motivo, e quem cuida da escala fica sabendo.',
					quando: 'Aparece quando você está na escala do próximo encontro.'
				},
				{
					id: 'inicio.ver-encontro',
					nome: 'Ver encontro',
					rotulos: ['Outras respostas', 'Ver encontro'],
					dentro: '.destaque',
					faz: 'Abre a página do encontro, com o convite, o mapa, as fotos e todas as respostas possíveis.',
					quando: 'Aparece quando há um encontro marcado.'
				},
				{
					id: 'inicio.agenda-completa',
					nome: 'Ver agenda completa',
					faz: 'Abre a agenda, com os próximos encontros e os que já passaram.',
					quando: 'Aparece quando há um encontro marcado.'
				},
				{
					id: 'inicio.primeiros-passos',
					nome: 'Primeiros passos',
					faz: [
						{
							se: 'rbac.manage',
							texto:
								'A lista do que falta para a equipe começar: cadastrar pessoas, marcar o primeiro encontro, conferir os tipos e criar um subgrupo.'
						},
						{
							texto:
								'O que ajuda a começar bem, como pôr uma foto e ligar os alertas. Cada passo é opcional, e "Agora não" fecha a lista.'
						}
					],
					quando: 'Aparece no começo, enquanto falta algum passo.'
				},
				{
					id: 'inicio.depois',
					nome: 'Depois do encontro',
					alvo: '.obrigado, .fotos',
					faz: [
						{
							se: 'responsibility.view',
							texto:
								'Quem serviu recebe um obrigado, com o atalho para onde já serviu, e as fotos novas aparecem para abrir.'
						},
						{
							texto:
								'As fotos e os vídeos novos do encontro aparecem aqui, para você abrir em um toque.'
						}
					],
					quando: 'Aparece nos dias seguintes a um encontro.'
				},
				{
					id: 'inicio.resumo',
					se: 'finance.view_own',
					seNao: 'attendance.report',
					nome: 'Seu resumo',
					faz: 'O seu subgrupo, a sua frequência em 90 dias e as suas contribuições. Toque em um deles para ver os detalhes.',
					quando: 'Aparece quando você já tem subgrupo, presença ou contribuição registrada.'
				},
				{
					id: 'inicio.pendencias',
					se: 'attendance.report',
					nome: 'Pendências',
					faz: [
						{
							se: 'account.manage',
							texto:
								'Tudo que espera uma decisão: pedidos de senha, cadastros, escalas e despesas. Cada linha leva ao lugar de resolver.'
						},
						{
							texto:
								'Tudo que espera uma decisão: cadastros para revisar, convites abertos e escalas. Cada linha leva ao lugar de resolver.'
						}
					],
					quando: 'Aparece quando há algo para resolver.'
				},
				{
					id: 'inicio.responsabilidades',
					se: 'responsibility.view',
					nome: 'Suas responsabilidades',
					faz: 'As próximas funções que estão com você, com o encontro e o dia. "Ver todas" abre o módulo Escalas.',
					quando: 'Aparece quando você está na escala de algum encontro.'
				},
				{
					id: 'inicio.aviso',
					nome: 'Último aviso',
					faz: 'O recado mais recente da liderança para você. "Ver todos" abre o módulo Avisos.',
					quando: 'Aparece quando há um aviso publicado para você.'
				},
				{
					id: 'inicio.draft',
					se: 'attendance.report',
					nome: 'Draft de equipes',
					faz: 'Atalho para o Draft, onde você monta times equilibrados para provas e jogos.'
				}
			]
		}
	]
};

export const MENU: ModuloEscrito = {
	id: 'menu',
	href: '/menu',
	proprio: { titulo: 'Menu', icone: 'grade', tom: 'inicio' },
	serve: [
		{
			em: 'desktop',
			texto:
				'O menu lateral leva a todos os módulos que o seu papel abre. No topo dele ficam a busca, as notificações e o tema.'
		},
		{
			em: 'mobile',
			texto:
				'A barra de baixo leva ao que mais se usa. "Menu" abre todos os módulos que o seu papel alcança e a sua conta.'
		}
	],
	pode: [
		'Ir a qualquer módulo em um toque',
		{ em: 'desktop', texto: 'Achar uma tela ou uma ação pelo nome' },
		'Trocar entre o tema claro e o escuro',
		'Sair da sua conta neste aparelho'
	],
	telas: [
		{
			id: 'menu.lateral',
			em: 'desktop',
			nome: 'Menu lateral',
			resumo: 'Fica sempre à vista, à esquerda da tela.',
			rota: '/inicio',
			alvo: '.lateral',
			botoes: [
				{
					id: 'menu.sino',
					nome: 'Notificações',
					alvo: '.lateral .sino',
					rotulos: ['Notificações'],
					faz: 'Abre as suas notificações. O número no sino conta as que você ainda não leu.'
				},
				{
					id: 'menu.tema',
					nome: 'Tema claro ou escuro',
					dentro: '.lateral',
					rotulos: ['Alternar tema claro ou escuro'],
					faz: 'Troca as cores do app entre claro e escuro. Vale só para este aparelho.'
				},
				{
					id: 'menu.busca',
					nome: 'Ir para…',
					dentro: '.lateral',
					faz: 'A busca rápida: digite o nome de uma tela ou de uma ação e aperte Enter. Ctrl K abre a busca de qualquer lugar.'
				},
				{
					id: 'menu.modulos',
					nome: 'Módulos',
					alvo: '#menu-principal',
					faz: [
						{
							se: 'attendance.report',
							texto:
								'Cada linha abre um módulo. O número ao lado conta o que espera por você ali, como uma escala para trocar.'
						},
						{ texto: 'Cada linha abre um módulo. Aqui só aparece o que o seu papel alcança.' }
					]
				},
				{
					id: 'menu.perfil',
					nome: 'O seu nome',
					alvo: '.lateral .quem',
					faz: [
						{
							se: 'person.view',
							texto: 'Abre o seu perfil, com os seus dados, a sua carta e os seus emblemas.'
						},
						{ texto: 'Abre a sua conta, com a troca de senha e os aparelhos conectados.' }
					]
				},
				{
					id: 'menu.recolher',
					nome: 'Recolher menu',
					dentro: '.lateral',
					faz: 'Deixa só os ícones e dá mais espaço para a tela. A tecla [ faz o mesmo.'
				},
				{
					id: 'menu.conta',
					nome: 'Aparelhos e Senha',
					rotulos: ['Aparelhos conectados', 'Alterar senha'],
					dentro: '.lateral',
					faz: 'Mostram em que aparelhos a sua conta está aberta e onde se cria uma senha nova.'
				},
				{
					id: 'menu.instalar',
					nome: 'Instalar o app',
					dentro: '.lateral',
					faz: 'Põe o Eagles junto dos outros aplicativos deste aparelho. A sua conta continua a mesma.',
					quando: 'Aparece quando o navegador permite instalar.'
				},
				{
					id: 'menu.sair',
					nome: 'Sair',
					dentro: '.lateral',
					faz: 'Encerra a sua conta neste aparelho. Nos outros aparelhos ela continua aberta.'
				}
			]
		},
		{
			id: 'menu.barra',
			em: 'mobile',
			nome: 'Barra de baixo e topo',
			resumo: 'Ficam na tela o tempo todo, em qualquer módulo.',
			rota: '/inicio',
			alvo: '.barra-inferior',
			botoes: [
				{
					id: 'menu.atalhos',
					nome: 'Barra de baixo',
					alvo: '.barra-inferior',
					faz: 'Os primeiros módulos do dia a dia, sempre à mão. O ícone colorido mostra em qual você está.'
				},
				{
					id: 'menu.tema',
					nome: 'Tema claro ou escuro',
					dentro: '.topo-movel',
					rotulos: ['Alternar tema claro ou escuro'],
					faz: 'Troca as cores do app entre claro e escuro. Vale só para este aparelho.'
				},
				{
					id: 'menu.sino',
					nome: 'Notificações',
					alvo: '.topo-movel a[href="/notificacoes"]',
					rotulos: ['Notificações'],
					faz: 'Abre as suas notificações. O número no sino conta as que você ainda não leu.'
				},
				{
					id: 'menu.perfil',
					nome: 'Suas iniciais',
					alvo: '.topo-movel .avatar',
					faz: 'Abrem o seu perfil, com a senha e os aparelhos conectados.'
				}
			]
		},
		{
			id: 'menu.gaveta',
			em: 'mobile',
			nome: 'Menu',
			resumo: 'Sobe com todos os módulos que o seu papel abre. Arraste para baixo para fechar.',
			rota: '/inicio',
			gaveta: true,
			alvo: '.gaveta .mapa',
			botoes: [
				{
					id: 'menu.recentes',
					nome: 'Visitados recentemente',
					alvo: '.gaveta .recentes',
					faz: 'As últimas telas que você abriu, para voltar a elas em um toque.',
					quando: 'Aparece depois que você abre outras telas.'
				},
				{
					id: 'menu.modulos',
					nome: 'Módulos',
					alvo: '.gaveta .grade',
					todos: true,
					faz: [
						{
							se: 'attendance.report',
							texto:
								'Cada quadro abre um módulo. O número conta o que espera por você ali, como uma escala para trocar.'
						},
						{ texto: 'Cada quadro abre um módulo. Aqui só aparece o que o seu papel alcança.' }
					]
				},
				{
					id: 'menu.conta',
					nome: 'Sua conta',
					rotulos: ['Meu perfil', 'Aparelhos conectados', 'Alterar senha'],
					dentro: '.gaveta',
					faz: 'O seu perfil, os aparelhos em que você entrou e a troca de senha.'
				},
				{
					id: 'menu.tour',
					nome: 'Tour guiado',
					dentro: '.gaveta',
					faz: 'Abre este tour. Ele começa do início, continua de onde parou ou explica a tela em que você está.'
				},
				{
					id: 'menu.instalar',
					nome: 'Instalar o app',
					dentro: '.gaveta',
					faz: 'Põe o Eagles junto dos outros aplicativos do aparelho. A sua conta continua a mesma.',
					quando: 'Aparece quando o navegador permite instalar.'
				},
				{
					id: 'menu.aparencia',
					nome: 'Aparência',
					alvo: '.gaveta .tema',
					rotulos: ['Aparência'],
					faz: '"Sistema" acompanha o aparelho. "Claro" e "Escuro" ficam fixos, só neste aparelho.'
				},
				{
					id: 'menu.sair',
					nome: 'Sair da conta',
					dentro: '.gaveta',
					faz: 'Encerra a sua conta neste aparelho. Nos outros aparelhos ela continua aberta.'
				}
			]
		}
	]
};
