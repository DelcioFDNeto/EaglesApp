import type { ModuloEscrito } from './tipos';

export const DRAFT: ModuloEscrito = {
	id: 'draft',
	href: '/draft',
	serve:
		'Divide a equipe em times equilibrados para provas e jogos, com cada pessoa em uma carta de jogador.',
	pode: [
		'Ver em que time você caiu, com a revelação animada',
		'Conhecer as cartas da equipe e comparar pessoas',
		{ seNao: 'person.update', texto: 'Montar times de teste, sem mexer no que está guardado' },
		{ se: 'person.update', texto: 'Avaliar as pessoas, que é de onde saem as cartas' },
		{ se: 'person.update', texto: 'Montar os times, guardar e apresentar para a equipe' }
	],
	comOutros: [
		{
			seNao: 'person.update',
			texto: 'Avaliar as pessoas e guardar os times da equipe é com conselheiros e líderes.'
		}
	],
	telas: [
		{
			id: 'draft.times',
			nome: 'Aba Times',
			resumo: 'O Draft mais novo da equipe, a sua carta e os Drafts anteriores.',
			rota: '/draft',
			aba: { tipo: 'aba', valor: 'times' },
			botoes: [
				{
					id: 'draft.comecar',
					nome: 'Montar os times',
					rotulos: ['Montar os times', 'Montar uns times de teste'],
					dentro: '#draft-painel-times',
					faz: [
						{
							se: 'person.update',
							texto: 'Leva à aba Montar para fazer o primeiro Draft da equipe.'
						},
						{ texto: 'Leva à aba Montar para você testar uma divisão. Nada muda para a equipe.' }
					],
					quando: 'Aparece enquanto não há nenhum Draft guardado.'
				},
				{
					id: 'draft.revelar',
					nome: 'Revelar meu time',
					rotulos: ['Revelar meu time', 'Ver a revelação', 'Rever a revelação'],
					faz: 'Abre a revelação animada, rodada por rodada, até o seu nome cair em um time. "Pular para o fim" encurta.',
					quando: 'Aparece quando a equipe tem um Draft guardado.'
				},
				{
					id: 'draft.ver-times',
					nome: 'Ver os times',
					faz: 'Mostra todos os times de uma vez, sem passar pela revelação.',
					quando: 'Aparece enquanto você ainda não viu o Draft mais novo.'
				},
				{
					id: 'draft.apresentar',
					se: 'person.update',
					nome: 'Convidar, Apresentar e Remover',
					rotulos: ['Convidar para a revelação', 'Apresentar', 'Remover'],
					dentro: '#draft-painel-times',
					faz: '"Convidar" manda o link no WhatsApp. "Apresentar" passa a revelação sozinha, para um telão. "Remover" apaga o Draft de todos.',
					quando: 'Aparece quando a equipe tem um Draft guardado.'
				},
				{
					id: 'draft.mandar-times',
					nome: 'Mandar os times no WhatsApp',
					rotulos: ['Mandar os times no WhatsApp', 'Copiar os times'],
					faz: 'Leva a lista dos times para a conversa da equipe. "Copiar os times" só copia o texto.',
					quando: 'Aparece em "Mais opções", depois que você vê os times.',
					abre: '#draft-painel-times details:not([open]) > summary'
				},
				{
					id: 'draft.na-mesa',
					nome: 'Abrir na mesa',
					faz: 'Leva estes times para a aba Montar, para você testar trocas. O que está guardado não muda.',
					quando: 'Aparece em "Mais opções", depois que você vê os times.',
					abre: '#draft-painel-times details:not([open]) > summary'
				},
				{
					id: 'draft.minha-carta',
					nome: 'Ver minha carta',
					rotulos: ['Ver minha carta', 'Completar meus dados'],
					faz: 'Abre a sua carta, com as notas e o naipe em que você se destaca. Sem avaliação ainda, o botão leva ao seu perfil.',
					quando: 'Aparece quando você está no elenco.'
				},
				{
					id: 'draft.avaliar',
					se: 'person.update',
					nome: 'Avaliar em sequência',
					rotulos: ['Avaliar em sequência', 'Avaliar agora'],
					faz: 'Abre as notas de quem ainda não foi avaliado, uma pessoa depois da outra.',
					quando: 'Aparece quando falta avaliar alguém.'
				},
				{
					id: 'draft.anteriores',
					nome: 'Drafts anteriores',
					faz: 'Guarda os times das outras vezes. Toque em um para ver como ficou.',
					quando: 'Aparece quando já houve mais de um Draft.'
				}
			]
		},
		{
			id: 'draft.elenco',
			nome: 'Aba Elenco',
			resumo: 'Cada pessoa em uma carta, com o naipe em que ela se destaca.',
			rota: '/draft',
			aba: { tipo: 'aba', valor: 'elenco' },
			botoes: [
				{
					id: 'draft.naipes',
					nome: 'Naipes',
					alvo: '.naipes',
					faz: 'Cada naipe é um ponto forte: Físico, Bíblico, Mental e Coordenação. O Coringa vai bem em todos. Toque para filtrar.'
				},
				{
					id: 'draft.buscar',
					nome: 'Buscar',
					alvo: '#draft-painel-elenco input[type="search"], #draft-painel-elenco .naipes ~ * input',
					faz: 'Acha uma pessoa pelo nome ou por uma habilidade, como "corrida" ou "memória".'
				},
				{
					id: 'draft.filtrar',
					nome: 'Filtrar e ordenar',
					faz: 'Escolhe quem mostrar, o subgrupo e a ordem: alfabética, pela média ou por uma das notas.'
				},
				{
					id: 'draft.comparar',
					nome: 'Comparar',
					dentro: '#draft-painel-elenco',
					faz: 'Marque duas ou três cartas e veja as notas lado a lado, no mesmo gráfico.'
				},
				{
					id: 'draft.carta',
					nome: 'Uma carta do elenco',
					alvo: '#draft-painel-elenco li button',
					faz: [
						{
							se: 'person.update',
							texto:
								'Abre a carta em tamanho grande. Ali você vê as notas, compara, abre a ficha e avalia a pessoa.'
						},
						{
							texto:
								'Abre a carta em tamanho grande. Ali você vê as notas e compara com outra pessoa.'
						}
					],
					quando: 'Aparece quando há pessoas no elenco.'
				}
			]
		},
		{
			id: 'draft.montar',
			nome: 'Aba Montar',
			resumo: [
				{
					se: 'person.update',
					texto: 'A mesa em que os times nascem. Só valem para a equipe depois de guardados.'
				},
				{ texto: 'Uma mesa para testar. O que você monta aqui não muda os times da equipe.' }
			],
			rota: '/draft',
			aba: { tipo: 'aba', valor: 'montar' },
			botoes: [
				{
					id: 'draft.quem-joga',
					nome: 'Quem joga',
					faz: 'Mostra quem entra na divisão. "Mudar" abre a lista, com atalhos para marcar os membros ou só quem já foi avaliado.'
				},
				{
					id: 'draft.quantos',
					nome: 'Quantos times',
					faz: 'Escolhe em quantos times a equipe se divide, de 2 a 8.'
				},
				{
					id: 'draft.foco',
					nome: 'O que equilibrar primeiro',
					faz: 'Diz qual força pesa mais na divisão, conforme a prova: corrida, conhecimento bíblico, estratégia.'
				},
				{
					id: 'draft.dividir',
					nome: 'Montar os times',
					rotulos: ['Montar os times', 'Montar de novo'],
					dentro: '#draft-painel-montar',
					faz: 'Divide as pessoas em times parecidos. Depois, toque em um nome para levar a pessoa a outro time.'
				},
				{
					id: 'draft.outra',
					nome: 'Outra combinação',
					rotulos: ['Outra combinação', 'Usar tribos de Israel'],
					faz: 'Mostra outra divisão tão equilibrada quanto a primeira. "Usar tribos de Israel" dá nome aos times.',
					quando: 'Aparece depois que os times estão montados.'
				},
				{
					id: 'draft.guardar',
					se: 'person.update',
					nome: 'Guardar os times',
					faz: 'Salva para a equipe. A partir daí, cada pessoa abre a revelação na aba Times.',
					quando: 'Aparece depois que os times estão montados.'
				},
				{
					id: 'draft.mandar',
					nome: 'Mandar no WhatsApp',
					rotulos: ['Mandar no WhatsApp', 'Copiar'],
					dentro: '#draft-painel-montar',
					faz: 'Leva a lista dos times para uma conversa. "Copiar" só copia o texto.',
					quando: 'Aparece depois que os times estão montados.'
				}
			]
		}
	]
};

export const ANIVERSARIANTES: ModuloEscrito = {
	id: 'aniversariantes',
	href: '/aniversariantes',
	serve: 'Mostra quem faz aniversário em cada mês e faz a festa no dia.',
	pode: [
		'Ver os aniversários do ano, mês a mês',
		'Mandar os parabéns pelo WhatsApp',
		{
			se: ['announcement.send', 'event.manage'],
			texto: 'Avisar a equipe no dia, para ninguém esquecer'
		}
	],
	telas: [
		{
			id: 'aniversariantes.tela',
			nome: 'Aniversariantes',
			resumo: 'O mês em rostos, com a lista de quem faz aniversário.',
			rota: '/aniversariantes',
			botoes: [
				{
					id: 'aniversariantes.agenda',
					nome: 'calendário de eventos',
					faz: 'Abre a agenda, em que os aniversários aparecem junto com os encontros e os feriados.'
				},
				{
					id: 'aniversariantes.proximo',
					nome: 'O próximo aniversário',
					alvo: 'button.proximo',
					faz: 'Diz quem faz aniversário a seguir e quantos dias faltam. Toque para ir ao dia.',
					quando: 'Aparece quando ninguém faz aniversário hoje.'
				},
				{
					id: 'aniversariantes.velas',
					nome: 'Soprar as velas',
					rotulos: ['Soprar as velas', 'Acender de novo'],
					faz: 'Apaga as velas do bolo na tela, só pela festa. Dá para acender de novo.',
					quando: 'Aparece no dia do aniversário de alguém.'
				},
				{
					id: 'aniversariantes.parabens',
					nome: 'Dar os parabéns',
					faz: 'Abre o WhatsApp com a mensagem escrita. Você só confere e envia.',
					quando: 'Aparece no dia do aniversário de alguém.'
				},
				{
					id: 'aniversariantes.avisar',
					se: ['announcement.send', 'event.manage'],
					nome: 'Avisar a equipe',
					faz: 'Manda uma notificação para a equipe lembrar da data. Vale uma vez por dia, com as notificações do app ligadas.',
					quando: 'Aparece no dia do aniversário de alguém.'
				},
				{
					id: 'aniversariantes.meses',
					nome: 'Mês anterior e Próximo mês',
					rotulos: ['Mês anterior', 'Próximo mês'],
					faz: 'Andam pelos meses do ano. Fora do mês de hoje, "Mês atual" traz você de volta.'
				},
				{
					id: 'aniversariantes.dia',
					nome: 'Um rosto no calendário',
					alvo: '.grade .dia.festa',
					faz: 'Leva até a pessoa na lista, com o dia do aniversário.',
					quando: 'Aparece quando alguém faz aniversário no mês.'
				}
			]
		}
	]
};

export const HALL: ModuloEscrito = {
	id: 'hall',
	href: '/hall-da-fama',
	serve:
		'Guarda as conquistas da equipe: os troféus, os premiados do Eagles Awards e quem já liderou.',
	pode: [
		'Ver cada troféu de perto, em 3D, com as fotos e a história',
		'Rever os premiados de cada ano',
		'Conhecer quem já liderou a equipe',
		{ se: 'hall.manage', texto: 'Cadastrar troféus, premiações e líderes de outros tempos' },
		{ se: 'hall.manage', texto: 'Preparar e apresentar a cerimônia do Eagles Awards' }
	],
	comOutros: [
		{
			seNao: 'hall.manage',
			texto: 'Cadastrar troféus, premiações e líderes é com conselheiros e líderes.'
		}
	],
	telas: [
		{
			id: 'hall.trofeus',
			nome: 'Aba Troféus',
			resumo: 'A estante da equipe, com os troféus de cada ano.',
			rota: '/hall-da-fama',
			aba: { tipo: 'aba', valor: 'trofeus' },
			botoes: [
				{
					id: 'hall.estudio',
					nome: 'Estúdio 3D',
					faz: [
						{
							se: 'hall.manage',
							texto:
								'Muda o tema, as luzes e os efeitos do Hall. A mudança fica neste aparelho até você salvar para a equipe.'
						},
						{ texto: 'Muda o tema, as luzes e os efeitos do Hall, só neste aparelho.' }
					]
				},
				{
					id: 'hall.visao',
					nome: 'Geral e Detalhe',
					alvo: '[aria-label="Visão da estante"]',
					rotulos: ['Geral', 'Detalhe'],
					faz: '"Geral" mostra a estante inteira. "Detalhe" passa de um troféu para o outro, com fotos e história.',
					quando: 'Aparece quando há troféus na estante.'
				},
				{
					id: 'hall.cadastrar-trofeu',
					se: 'hall.manage',
					nome: 'Cadastrar troféu',
					faz: 'Abre o cadastro: nome, ano, modelo, arte do evento, fotos e o texto sobre a conquista.'
				},
				{
					id: 'hall.trofeu',
					nome: 'Um troféu da estante',
					alvo: '.estante button.item',
					faz: 'Abre o troféu em 3D, que gira com o dedo, com a conquista, as fotos e o botão de compartilhar o link.',
					quando: 'Aparece quando há troféus na estante.'
				}
			]
		},
		{
			id: 'hall.premios',
			nome: 'Aba Eagles Awards',
			resumo: 'Os premiados de cada ano, um card por categoria.',
			rota: '/hall-da-fama',
			aba: { tipo: 'aba', valor: 'premios' },
			botoes: [
				{
					id: 'hall.ano',
					nome: 'Ano',
					alvo: '.campo-ano',
					rotulos: ['Ano'],
					faz: 'Troca a edição do prêmio que está na tela.',
					quando: 'Aparece quando há uma premiação publicada.'
				},
				{
					id: 'hall.compartilhar',
					nome: 'Compartilhar',
					dentro: '.barra',
					faz: 'Manda o link daquele ano. Quem abre precisa ter acesso ao app.',
					quando: 'Aparece quando há uma premiação publicada.'
				},
				{
					id: 'hall.cerimonia',
					se: 'hall.manage',
					nome: 'Abrir cerimônia',
					faz: 'Abre a apresentação da noite em tela cheia, para um telão: abertura, indicados, vencedores e encerramento.',
					quando: 'Aparece quando há uma premiação publicada.'
				},
				{
					id: 'hall.premiacoes',
					se: 'hall.manage',
					nome: 'Gerenciar premiações',
					rotulos: ['Gerenciar premiações', 'Criar premiação'],
					faz: 'Abre as edições do prêmio. Em cada uma ficam as categorias, os concorrentes, os textos da noite e os créditos.'
				},
				{
					id: 'hall.card',
					nome: 'Um card de categoria',
					alvo: '.resultados .card',
					faz: 'Vira o card e mostra quem concorreu e quem venceu naquela categoria.',
					quando: 'Aparece quando há uma premiação publicada.'
				}
			]
		},
		{
			id: 'hall.lideres',
			nome: 'Aba Líderes',
			resumo: 'O mural de quem lidera hoje e de quem já liderou.',
			rota: '/hall-da-fama',
			aba: { tipo: 'aba', valor: 'lideres' },
			botoes: [
				{
					id: 'hall.acrescentar-lider',
					se: 'hall.manage',
					nome: 'Acrescentar líder',
					faz: 'Cadastra quem liderou antes do app, com foto, período e história. Quem recebe um mandato entra sozinho.'
				},
				{
					id: 'hall.retrato',
					nome: 'Um retrato do mural',
					alvo: '.mural .retratos button',
					faz: 'Abre o retrato em tamanho grande, com o período em que a pessoa liderou, a frase e o que ela deixou.',
					quando: 'Aparece quando há alguém no mural.'
				},
				{
					id: 'hall.contar-historia',
					se: 'hall.manage',
					nome: 'Contar esta história',
					faz: 'Escreve a frase e o legado daquela pessoa. Depois de escrita, o botão vira "Editar".',
					quando: 'Aparece com o retrato aberto.'
				},
				{
					id: 'hall.escondidos',
					se: 'hall.manage',
					nome: 'Escondidos do mural',
					faz: 'Guarda quem você tirou do mural. "Mostrar" devolve a pessoa ao lugar dela.',
					quando: 'Aparece quando alguém está escondido.'
				}
			]
		}
	]
};
