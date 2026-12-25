import type { ModuloEscrito } from './tipos';

const GERA_LEMBRETES = ['announcement.send', 'event.manage'] as const;

export const NOTIFICACOES: ModuloEscrito = {
	id: 'notificacoes',
	href: '/notificacoes',
	proprio: { titulo: 'Notificações', icone: 'sino', tom: 'comunicacao' },
	serve: [
		{
			se: 'responsibility.view',
			texto:
				'Junta o que chega para você: lembretes de encontro, escala, presença e os avisos da equipe.'
		},
		{ texto: 'Junta o que chega para você: lembretes de encontro e os avisos da equipe.' }
	],
	pode: [
		'Abrir o que chegou e marcar como lido',
		'Filtrar por assunto e buscar',
		'Receber alertas neste aparelho, mesmo com o app fechado',
		'Escolher o que receber e o horário de silêncio',
		{ se: GERA_LEMBRETES, texto: 'Gerar na hora os lembretes dos próximos encontros' }
	],
	telas: [
		{
			id: 'notificacoes.tela',
			nome: 'Notificações',
			resumo: 'O que chegou para você, do mais novo para o mais antigo.',
			rota: '/notificacoes',
			botoes: [
				{
					id: 'notificacoes.preferencias',
					nome: 'Preferências e silêncio',
					faz: 'Abre a escolha do que você quer receber e do horário em que nada toca, como à noite.'
				},
				{
					id: 'notificacoes.filtro',
					nome: 'Todas e Não lidas',
					rotulos: ['Todas', 'Não lidas'],
					dentro: '.barra-controles',
					faz: 'Trocam entre tudo o que chegou e só o que você ainda não abriu.'
				},
				{
					id: 'notificacoes.marcar-todas',
					nome: 'Marcar todas como lidas',
					faz: 'Limpa o número do sino de uma vez. As notificações continuam na lista.',
					quando: 'Aparece quando há notificação não lida.'
				},
				{
					id: 'notificacoes.limpar',
					nome: 'Limpar lidas',
					faz: 'Apaga da lista o que você já leu.',
					quando: 'Aparece quando há notificação lida.'
				},
				{
					id: 'notificacoes.lembretes',
					se: GERA_LEMBRETES,
					nome: 'Gerar lembretes agora',
					faz: 'Cria na hora os lembretes que estão por vir, sem esperar o horário automático. Precisa das notificações ligadas.'
				},
				{
					id: 'notificacoes.tipos',
					nome: 'Os assuntos',
					alvo: '.pill-filtro',
					faz: 'Mostram só um assunto: encontros, avisos, aniversários e outros. "Todos" volta à lista inteira.',
					quando: 'Aparece quando há notificações.'
				},
				{
					id: 'notificacoes.buscar',
					nome: 'Buscar nas notificações',
					faz: 'Acha uma notificação por uma palavra do título ou do texto.',
					quando: 'Aparece quando há notificações.'
				},
				{
					id: 'notificacoes.item',
					nome: 'Abrir, Marcar como lida e Remover',
					rotulos: ['Abrir', 'Marcar como lida', 'Remover'],
					faz: '"Abrir" leva ao assunto e já marca como lida. "Remover" tira a notificação da sua lista.',
					quando: 'Aparece em cada notificação.'
				},
				{
					id: 'notificacoes.alertas',
					nome: 'Alertas neste aparelho',
					alvo: '#alertas',
					rotulos: ['Alertas neste aparelho'],
					faz: 'Liga os alertas que chegam com o app fechado. Vale só para este aparelho, e dá para testar e desligar.'
				}
			]
		}
	]
};

export const CONTA: ModuloEscrito = {
	id: 'conta',
	href: '/perfil',
	proprio: { titulo: 'Sua conta', icone: 'perfil', tom: 'neutro' },
	serve: [
		{
			se: 'person.view',
			texto:
				'Reúne o que é seu: dados, foto, a carta de jogador, os emblemas, a senha e os aparelhos em que você entrou.'
		},
		{ texto: 'Cuida do seu acesso: a senha e os aparelhos em que você entrou.' }
	],
	pode: [
		{ se: 'person.view', texto: 'Editar os seus dados e enquadrar a sua foto' },
		{ se: 'person.view', texto: 'Ver a sua frequência e onde você já serviu' },
		{ se: 'person.view', texto: 'Escolher até três emblemas para a sua carta' },
		{ se: 'person.view', texto: 'Dar ou retirar os seus consentimentos' },
		'Trocar a senha',
		'Desconectar aparelhos que não são seus'
	],
	comOutros: [
		{
			seNao: 'person.view',
			texto: 'A carta de jogador, os emblemas e os seus dados abrem quando você virar membro.'
		}
	],
	telas: [
		{
			id: 'conta.perfil',
			se: 'person.view',
			nome: 'Meu perfil',
			resumo: 'A sua carta, os seus dados e a sua história na equipe.',
			rota: '/perfil',
			botoes: [
				{
					id: 'perfil.carta',
					nome: 'O seu cartão Eagles',
					alvo: '[aria-label="Seu cartão Eagles"]',
					faz: 'A sua carta na equipe, com foto, cargo, talentos e os emblemas que você escolheu mostrar.'
				},
				{
					id: 'perfil.editar',
					nome: 'Editar perfil',
					faz: 'Abre os seus dados: nome, contatos, foto com enquadramento, vínculos e o que ajuda no Draft.'
				},
				{
					id: 'perfil.draft',
					nome: 'Ver Draft',
					faz: 'Leva ao Draft, para ver a sua carta ao lado das outras e o time em que você caiu.'
				},
				{
					id: 'perfil.avaliar',
					se: 'person.update',
					nome: 'Avaliar',
					faz: 'Muda as suas próprias notas do Draft, como você faz com as dos outros.'
				},
				{
					id: 'perfil.frequencia',
					nome: 'Minha frequência',
					faz: 'Em quantos encontros você esteve nos últimos 3 meses. Só conta encontro com chamada feita.'
				},
				{
					id: 'perfil.serviu',
					nome: 'Onde você serviu',
					faz: 'As funções que você já cumpriu nos encontros, com quantas vezes foi cada uma.',
					quando: 'Aparece depois que você serve em um encontro.'
				},
				{
					id: 'perfil.emblemas',
					nome: 'Seus emblemas',
					faz: 'O que você já ganhou e o que falta. Toque em um para pôr na sua carta ou para saber como se ganha.'
				},
				{
					id: 'perfil.campos',
					nome: 'Mais sobre você',
					rotulos: ['Mais sobre'],
					faz: 'Perguntas que a liderança criou para a equipe. Toque em "Preencher" para responder.',
					quando: 'Aparece quando a liderança cria perguntas extras.'
				},
				{
					id: 'perfil.consentimentos',
					nome: 'Consentimentos (LGPD)',
					faz: 'O que você autorizou a equipe a guardar e usar, com o dia. Dá para retirar quando quiser.',
					quando: 'Aparece quando há alguma autorização registrada ou a confirmar.'
				},
				{
					id: 'perfil.historico',
					nome: 'Histórico na comunidade',
					faz: 'Cada passo da sua caminhada, de visitante a membro, com o dia.',
					quando: 'Aparece depois da primeira mudança de estágio.'
				}
			]
		},
		{
			id: 'conta.atalhos',
			seNao: 'person.view',
			nome: 'Sua conta',
			resumo: 'O começo da sua conta. O perfil completo abre quando você virar membro.',
			rota: '/perfil',
			botoes: [
				{
					id: 'atalhos.senha',
					nome: 'Alterar senha',
					dentro: 'main',
					faz: 'Abre a tela em que você cria uma senha nova.'
				},
				{
					id: 'atalhos.aparelhos',
					nome: 'Aparelhos conectados',
					dentro: 'main',
					faz: 'Mostra onde a sua conta está aberta, para você desconectar o que não usa mais.'
				}
			]
		},
		{
			id: 'conta.senha',
			nome: 'Alterar senha',
			resumo: 'A troca da senha com que você entra no app.',
			rota: '/conta/senha',
			botoes: [
				{
					id: 'senha.atual',
					nome: 'Senha atual',
					faz: 'Confirma que é você mesmo. Se não lembra, saia e toque em "Esqueci minha senha" na entrada.',
					quando: 'Aparece quando a sua conta já tem senha.'
				},
				{
					id: 'senha.nova',
					nome: 'Nova senha',
					rotulos: ['Nova senha', 'Repita a nova senha'],
					faz: 'Escreva a senha nova duas vezes. O app mostra, enquanto você digita, o que ainda falta para ela valer.'
				},
				{
					id: 'senha.outros',
					nome: 'Desconectar os outros aparelhos',
					faz: 'Com isto marcado, só este aparelho continua dentro. Bom para quando alguém sabe a sua senha.'
				},
				{
					id: 'senha.salvar',
					nome: 'Salvar nova senha',
					faz: 'Troca a senha na hora. Da próxima vez, você entra com a nova.'
				}
			]
		},
		{
			id: 'conta.aparelhos',
			nome: 'Aparelhos conectados',
			resumo: 'Cada aparelho em que você entrou, com o dia e o último uso.',
			rota: '/conta/sessoes',
			botoes: [
				{
					id: 'aparelhos.lista',
					nome: 'Os seus aparelhos',
					alvo: 'main ul > li',
					faz: 'Confira se todos são seus. O que você está usando agora vem marcado como "este aparelho".'
				},
				{
					id: 'aparelhos.desconectar',
					nome: 'Desconectar outros aparelhos',
					faz: 'Encerra a sua conta em todos, menos neste. O app pede para confirmar antes.',
					quando: 'Aparece quando a sua conta está aberta em outro aparelho.'
				}
			]
		}
	]
};
