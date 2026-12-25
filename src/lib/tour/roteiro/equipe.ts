import type { ModuloEscrito } from './tipos';

const SUBGRUPO = { de: 'subgrupo' } as const;
const SEM_SUBGRUPO = 'Abre quando há subgrupos criados.';

export const GRUPOS: ModuloEscrito = {
	id: 'grupos',
	href: '/grupos',
	serve: 'Mostra os subgrupos da equipe e quem está em cada um. Cada pessoa fica em um por vez.',
	pode: [
		'Ver os subgrupos e quem está em cada um',
		{ se: 'person.create', texto: 'Abrir a ficha de cada pessoa' },
		{ se: 'group.update', texto: 'Mudar o nome e a descrição de um subgrupo' },
		{ se: 'group.assign_member', texto: 'Passar pessoas de um subgrupo para outro' },
		{ se: 'group.manage', texto: 'Criar, arquivar e reativar subgrupos' }
	],
	comOutros: [
		{
			seNao: 'group.assign_member',
			texto:
				'Mudar pessoas de subgrupo é com conselheiros e líderes. Criar e arquivar, só com os líderes.'
		},
		{ seNao: 'group.manage', texto: 'Criar e arquivar subgrupos é só com os líderes.' }
	],
	telas: [
		{
			id: 'grupos.lista',
			nome: 'Lista de subgrupos',
			resumo: 'Todos os subgrupos ativos, com o número de pessoas em cada um.',
			rota: '/grupos',
			botoes: [
				{
					id: 'grupos.arquivados',
					se: 'group.manage',
					nome: 'Mostrar subgrupos arquivados',
					faz: 'Traz de volta à lista os que já foram arquivados, para você consultar ou reativar.'
				},
				{
					id: 'grupos.cartao',
					nome: 'Um subgrupo da lista',
					alvo: 'a.grupo-item',
					faz: 'Abre o subgrupo, com a descrição e quem está nele.',
					quando: 'Aparece quando há subgrupos criados.'
				},
				{
					id: 'grupos.criar',
					se: 'group.manage',
					nome: 'Criar subgrupo',
					faz: 'Com o nome e, se quiser, uma descrição, o subgrupo já fica pronto para receber pessoas.'
				}
			]
		},
		{
			id: 'grupos.pagina',
			nome: 'Página do subgrupo',
			resumo: 'Quem está no subgrupo e quem chegou ou saiu há pouco.',
			rota: SUBGRUPO,
			quando: SEM_SUBGRUPO,
			botoes: [
				{
					id: 'grupo.editar',
					se: 'group.update',
					nome: 'Editar subgrupo',
					faz: 'Muda o nome e a descrição. Quem está nele continua onde está.'
				},
				{
					id: 'grupo.arquivar',
					se: 'group.manage',
					nome: 'Arquivar subgrupo',
					rotulos: ['Arquivar subgrupo', 'Reativar subgrupo'],
					faz: 'Tira das listas um subgrupo vazio e sem eventos marcados. O histórico fica, e dá para reativar.'
				},
				{
					id: 'grupo.integrantes',
					nome: 'Integrantes',
					alvo: '.lista-membros',
					rotulos: ['Integrantes'],
					faz: [
						{
							se: 'person.create',
							texto:
								'Quem está no subgrupo, com o cargo de cada um. Toque em um nome para abrir a ficha.'
						},
						{ texto: 'Quem está no subgrupo, com o cargo de cada pessoa.' }
					],
					quando: 'Aparece quando o subgrupo tem pessoas.'
				},
				{
					id: 'grupo.mover',
					se: 'group.assign_member',
					nome: 'Marque quem vai mudar de subgrupo',
					alvo: '.lista-membros .marcar',
					rotulos: ['Marque quem vai mudar de subgrupo'],
					faz: 'Marque as pessoas, escolha o destino e toque em "Mover". O motivo é opcional e fica no histórico.',
					quando: 'Aparece quando o subgrupo tem pessoas.'
				},
				{
					id: 'grupo.movimento',
					se: 'group.assign_member',
					nome: 'Chegadas e saídas recentes',
					faz: 'Quem entrou e quem saiu do subgrupo, com o dia e o motivo.',
					quando: 'Aparece depois que alguém entra ou sai.'
				}
			]
		}
	]
};

export const ESCALAS: ModuloEscrito = {
	id: 'escalas',
	href: '/responsabilidades',
	serve: 'Diz quem cuida de cada função em cada encontro, e se a pessoa pode ou precisa trocar.',
	pode: [
		'Ver as funções que estão com você e dizer se pode',
		'Ver a escala de cada encontro',
		'Mandar a escala pelo WhatsApp',
		{
			se: 'responsibility.manage',
			texto: 'Montar a escala, com a sugestão automática ou pessoa por pessoa'
		},
		{ se: 'responsibility.manage', texto: 'Trocar quem não pode e confirmar quem vai' },
		{ se: 'responsibility.manage', texto: 'Criar as funções que a equipe usa' }
	],
	comOutros: [
		{
			seNao: 'responsibility.manage',
			texto: 'Montar a escala, trocar pessoas e criar funções é com conselheiros e líderes.'
		}
	],
	telas: [
		{
			id: 'escalas.minhas',
			nome: 'Aba Minhas',
			resumo: 'As funções que estão com você, nos próximos encontros e nos que já passaram.',
			rota: '/responsabilidades',
			aba: { tipo: 'aba', valor: 'minhas' },
			botoes: [
				{
					id: 'escalas.encontro',
					nome: 'O nome do encontro',
					alvo: '[aria-label="Minhas responsabilidades"] .item a',
					faz: 'Abre a página do encontro em que a função está com você.',
					quando: 'Aparece quando você está em alguma escala.'
				},
				{
					id: 'escalas.posso',
					nome: 'Posso e Não posso',
					rotulos: ['Posso', 'Não posso'],
					faz: 'Respondem se você pode cumprir a função. O motivo é opcional, e quem cuida da escala fica sabendo.',
					quando: 'Aparece quando uma função espera a sua resposta.'
				}
			]
		},
		{
			id: 'escalas.por-encontro',
			nome: 'Aba Escala por encontro',
			resumo: 'Escolha um encontro e veja quem está em cada função.',
			rota: '/responsabilidades',
			aba: { tipo: 'aba', valor: 'escala' },
			botoes: [
				{
					id: 'escalas.seletor',
					nome: 'Encontro',
					alvo: '#seletor-evento',
					rotulos: ['Encontro'],
					faz: 'Troca o encontro que está na tela. A escala dele aparece logo abaixo.',
					quando: 'Aparece quando há encontros marcados.'
				},
				{
					id: 'escalas.compartilhar',
					seNao: 'responsibility.manage',
					nome: 'Compartilhar escala no WhatsApp',
					faz: 'Abre o WhatsApp com a lista de quem faz o quê, pronta para mandar ao grupo.',
					quando: 'Aparece quando o encontro já tem alguém na escala.'
				},
				{
					id: 'escalas.sugestao',
					se: 'responsibility.manage',
					nome: 'Gerar sugestão de escala',
					faz: 'Propõe quem faz o quê, pelas respostas ao encontro e por quem serviu há menos tempo. Nada vale até você confirmar.'
				},
				{
					id: 'escalas.proposta',
					se: 'responsibility.manage',
					nome: 'Confirmar proposta e Descartar proposta',
					rotulos: ['Confirmar proposta', 'Descartar proposta'],
					faz: 'Confirmar torna a sugestão oficial. Descartar apaga só a sugestão e deixa a escala como estava.',
					quando: 'Aparece quando há uma sugestão esperando a sua decisão.'
				},
				{
					id: 'escalas.enviar',
					se: 'responsibility.manage',
					nome: 'Enviar no WhatsApp',
					faz: 'Abre o WhatsApp com a lista de quem faz o quê, pronta para mandar ao grupo.',
					quando: 'Aparece quando o encontro já tem alguém na escala.'
				},
				{
					id: 'escalas.trocar',
					se: 'responsibility.manage',
					nome: 'Trocar',
					faz: 'Sugere quem pode entrar no lugar e mostra quem já confirmou presença. "Salvar troca" passa a função para a pessoa escolhida.',
					quando: 'Aparece ao lado de cada pessoa da escala.'
				},
				{
					id: 'escalas.marcar',
					se: 'responsibility.manage',
					nome: 'Confirmar, Marcar cumprida e Remover',
					rotulos: ['Confirmar', 'Marcar cumprida', 'Remover'],
					dentro: '[aria-label="Escala por encontro"] .item',
					faz: '"Confirmar" fecha a proposta. "Marcar cumprida" registra que a pessoa serviu. "Remover" tira a pessoa da escala.',
					quando: 'Aparece ao lado de cada pessoa da escala.'
				},
				{
					id: 'escalas.manual',
					se: 'responsibility.manage',
					nome: 'Adicionar à escala',
					faz: 'Escolha a função e a pessoa, sem passar pela sugestão. Ela responde se pode, no encontro ou na aba Minhas.'
				}
			]
		},
		{
			id: 'escalas.tipos',
			nome: 'Aba Tipos',
			resumo: 'As funções que existem na equipe e o que cada uma faz.',
			rota: '/responsabilidades',
			aba: { tipo: 'aba', valor: 'tipos' },
			botoes: [
				{
					id: 'escalas.categoria-fixa',
					se: 'responsibility.manage',
					nome: 'Categoria fixa de',
					faz: 'Liga a função a um tipo de encontro. Todo encontro novo daquele tipo já vem com ela na escala.',
					quando: 'Aparece quando há funções cadastradas.'
				},
				{
					id: 'escalas.desativar',
					se: 'responsibility.manage',
					nome: 'Desativar',
					dentro: '[aria-label="Tipos de responsabilidade"] .item',
					faz: 'Tira a função das próximas escalas. O histórico de quem já serviu nela continua.',
					quando: 'Aparece quando há funções cadastradas.'
				},
				{
					id: 'escalas.criar',
					se: 'responsibility.manage',
					nome: 'Criar responsabilidade',
					faz: 'Com o nome preenchido, a função nova já pode entrar na escala de qualquer encontro.'
				}
			]
		}
	]
};

export const TAREFAS: ModuloEscrito = {
	id: 'tarefas',
	href: '/tarefas',
	serve:
		'Guarda os combinados da equipe, com responsável e prazo, para nada se perder na conversa.',
	pode: [
		'Ver as tarefas da equipe e separar as suas',
		'Concluir e reabrir o que está com você',
		{ se: 'responsibility.manage', texto: 'Criar tarefas, escolher quem cuida e cancelar' }
	],
	comOutros: [
		{
			seNao: 'responsibility.manage',
			texto: 'Criar e cancelar tarefas é com conselheiros e líderes.'
		}
	],
	telas: [
		{
			id: 'tarefas.tela',
			nome: 'Tarefas',
			resumo: 'O que está aberto e o que já foi feito.',
			rota: '/tarefas',
			botoes: [
				{
					id: 'tarefas.filtro',
					nome: 'Abertas, Concluídas e Todas',
					alvo: '[aria-label="Mostrar"]',
					rotulos: ['Abertas', 'Concluídas', 'Todas'],
					faz: 'Escolhem o que aparece na lista. A tela abre no que ainda falta fazer.'
				},
				{
					id: 'tarefas.minhas',
					nome: 'Só as minhas',
					faz: 'Deixa na lista só as tarefas que estão no seu nome.'
				},
				{
					id: 'tarefas.nova',
					se: 'responsibility.manage',
					nome: 'Nova tarefa',
					faz: 'Abre o cadastro: o que fazer, detalhes, responsável, prazo e subgrupo. Só o primeiro é obrigatório.'
				},
				{
					id: 'tarefas.concluir',
					nome: 'Concluir e Reabrir',
					rotulos: ['Concluir', 'Reabrir'],
					faz: '"Concluir" tira a tarefa das abertas. Se foi cedo demais, "Reabrir" devolve.',
					quando: [
						{
							se: 'responsibility.manage',
							texto: 'Aparece em cada tarefa que você pode mudar.'
						},
						{ texto: 'Aparece nas tarefas que estão no seu nome.' }
					]
				},
				{
					id: 'tarefas.cancelar',
					se: 'responsibility.manage',
					nome: 'Cancelar',
					dentro: 'main li',
					faz: 'Encerra a tarefa que não faz mais sentido, sem contar como concluída.',
					quando: 'Aparece nas tarefas abertas.'
				}
			]
		}
	]
};

export const AVISOS: ModuloEscrito = {
	id: 'avisos',
	href: '/comunicacao',
	serve: 'É onde a liderança fala com a equipe, e de onde saem os textos prontos para o WhatsApp.',
	pode: [
		'Ler os avisos que são para você e mandar adiante no WhatsApp',
		'Montar a mensagem de um encontro a partir de um modelo',
		'Escolher o que você recebe e a que horas o app fica em silêncio',
		{ se: 'announcement.create', texto: 'Escrever avisos e escolher quem recebe' },
		{ se: 'announcement.create', texto: 'Guardar modelos de mensagem para a equipe usar' }
	],
	comOutros: [
		{
			seNao: 'announcement.create',
			texto: 'Publicar avisos e guardar modelos é com conselheiros e líderes.'
		}
	],
	telas: [
		{
			id: 'avisos.lista',
			nome: 'Aba Avisos',
			resumo: 'Os recados da liderança para você, do mais novo para o mais antigo.',
			rota: '/comunicacao',
			aba: { tipo: 'aba', valor: 'avisos' },
			botoes: [
				{
					id: 'avisos.novo',
					se: 'announcement.create',
					nome: 'Novo aviso',
					faz: 'Abre o editor: título, mensagem e quem recebe (todos, um subgrupo, um estágio ou um papel). Dá para publicar na hora ou guardar o rascunho.'
				},
				{
					id: 'avisos.whatsapp',
					nome: 'WhatsApp e Copiar',
					rotulos: ['WhatsApp', 'Abrir wa.me', 'Copiar'],
					dentro: 'main li',
					faz: 'Levam o texto do aviso para fora do app: direto no WhatsApp, ou copiado para colar onde quiser.',
					quando: 'Aparece em cada aviso da lista.'
				},
				{
					id: 'avisos.cuidar',
					se: 'announcement.create',
					nome: 'Publicar, Arquivar e Excluir',
					rotulos: ['Publicar', 'Arquivar', 'Excluir'],
					dentro: 'main li',
					faz: '"Publicar" solta um rascunho. "Arquivar" tira o aviso da lista da equipe. "Excluir" apaga de vez.',
					quando: 'Aparece em cada aviso da lista.'
				}
			]
		},
		{
			id: 'avisos.modelos',
			nome: 'Aba Modelos e WhatsApp',
			resumo: 'Textos prontos que se completam sozinhos com os dados de um encontro.',
			rota: '/comunicacao',
			aba: { tipo: 'aba', valor: 'modelos' },
			botoes: [
				{
					id: 'avisos.modelo',
					nome: 'Modelo',
					faz: 'Escolhe o texto de partida. Os modelos que a equipe guardou aparecem junto com os do app.'
				},
				{
					id: 'avisos.referencia',
					nome: 'Encontro de referência',
					faz: 'É dele que saem o nome, o dia, a hora e o lugar que entram na mensagem.',
					quando: 'Aparece quando há encontros marcados.'
				},
				{
					id: 'avisos.montar',
					nome: 'Montar mensagem',
					faz: 'Junta o modelo com o encontro. O texto aparece embaixo, e você muda o que quiser antes de mandar.'
				},
				{
					id: 'avisos.mandar',
					nome: 'Abrir no WhatsApp (wa.me)',
					rotulos: ['Abrir no WhatsApp (wa.me)', 'Copiar texto'],
					faz: 'Abre o WhatsApp com a mensagem escrita, para você escolher a conversa. "Copiar texto" só copia.',
					quando: 'Aparece depois que você monta a mensagem.'
				},
				{
					id: 'avisos.salvar-modelo',
					se: 'announcement.create',
					nome: 'Salvar modelo',
					faz: 'Guarda um texto com espaços como {{evento}} e {{data}}, que o app preenche na hora de usar.'
				}
			]
		},
		{
			id: 'avisos.preferencias',
			nome: 'Aba Preferências',
			resumo: 'O que chega até você, por onde e em que horário.',
			rota: '/comunicacao',
			aba: { tipo: 'aba', valor: 'preferencias' },
			botoes: [
				{
					id: 'avisos.receber',
					nome: 'O que você quer receber',
					faz: 'Liga ou desliga cada tipo de aviso: recados, encontros, presença sem resposta e escalas.'
				},
				{
					id: 'avisos.canais',
					nome: 'Canais de entrega',
					faz: 'Escolhe se os avisos chegam também com o app fechado e no seu WhatsApp, quando a equipe usa esses canais.'
				},
				{
					id: 'avisos.silencio',
					nome: 'Janela de silêncio',
					faz: 'Entre esses horários o app não chama você. O padrão é das 22h às 7h.'
				},
				{
					id: 'avisos.salvar',
					nome: 'Salvar preferências',
					faz: 'Grava as suas escolhas. Elas valem para a sua conta, em qualquer aparelho.'
				}
			]
		}
	]
};
