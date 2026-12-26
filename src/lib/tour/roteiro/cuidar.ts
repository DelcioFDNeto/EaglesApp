import { NOME_DO_ASSISTENTE } from '$shared/assistente';
import type { ModuloEscrito } from './tipos';

const PESSOA = { de: 'pessoa' } as const;
const GERE_O_CAIXA = ['finance.approve', 'settings.manage'] as const;
const VE_O_CAIXA = ['finance.view_all', 'finance.view_group'] as const;
const DECIDE_DESPESA = ['finance.review', 'finance.approve'] as const;
/** Quem cuida só de um subgrupo entrega emblemas, mas não muda os da equipe. */
const CUIDA_DA_EQUIPE = 'Aparece para quem cuida da equipe toda, e não só de um subgrupo.';

export const PESSOAS: ModuloEscrito = {
	id: 'pessoas',
	href: '/pessoas',
	serve:
		'Reúne o cadastro da equipe: quem já faz parte, quem está chegando, os convites de acesso e a ficha de cada pessoa.',
	pode: [
		'Cadastrar alguém e mandar o convite de acesso',
		'Mandar o link de cadastro e revisar as fichas que chegam',
		'Cuidar da ficha: dados, notas do Draft, subgrupo e emblemas',
		'Acompanhar a caminhada de quem está chegando',
		{ se: 'rbac.manage', texto: 'Tornar alguém membro ou conselheiro' },
		{ se: 'person.delete', texto: 'Remover alguém do cadastro e restaurar depois' }
	],
	comOutros: [
		{
			seNao: 'rbac.manage',
			texto: 'Tornar alguém membro ou conselheiro e remover do cadastro é só com os líderes.'
		}
	],
	telas: [
		{
			id: 'pessoas.lista',
			nome: 'Lista de pessoas',
			resumo: 'Todo mundo do cadastro, com o cargo, o subgrupo e a situação do acesso ao app.',
			rota: '/pessoas',
			botoes: [
				{
					id: 'pessoas.link',
					nome: 'Cadastro pelo link',
					faz: 'Abre as fichas que esperam revisão, os pedidos de acesso e o link que você manda para quem vai se cadastrar.'
				},
				{
					id: 'pessoas.cadastrar',
					nome: 'Cadastrar pessoa',
					faz: 'Abre o formulário: nome, contato, subgrupo e estágio. Se quiser, o convite de acesso já sai pronto no fim.'
				},
				{
					id: 'pessoas.buscar',
					nome: 'Buscar por nome',
					faz: 'Filtra a lista enquanto você digita, com ou sem acento.'
				},
				{
					id: 'pessoas.ordenar',
					nome: 'Ordenar',
					faz: 'Põe a lista por nome, por tempo na equipe ou por entrada mais recente.',
					quando: 'Aparece quando alguém tem a data de entrada registrada.'
				},
				{
					id: 'pessoas.nome',
					nome: 'O nome de uma pessoa',
					alvo: 'li.pessoa a.nome',
					faz: 'Abre a ficha dela, com dados, presença, emblemas e histórico.'
				},
				{
					id: 'pessoas.convidar',
					nome: 'Convidar',
					rotulos: ['Convidar', 'Reenviar'],
					faz: 'Gera o link com que a pessoa cria a senha. Depois, é só enviar pelo WhatsApp ou copiar. "Reenviar" faz um link novo.',
					quando: 'Aparece em quem ainda não tem acesso ao app.'
				}
			]
		},
		{
			id: 'pessoas.cadastros',
			nome: 'Cadastros pelo link',
			resumo: 'O que chegou de fora: fichas preenchidas pelo link e pedidos de acesso.',
			rota: '/pessoas/cadastros',
			botoes: [
				{
					id: 'cadastros.pedidos',
					nome: 'Pedidos de acesso',
					faz: 'Quem pediu para entrar pela tela de login. O app diz se já conhece a pessoa e deixa a resposta pronta para enviar.',
					quando: 'Aparece quando alguém pediu acesso.'
				},
				{
					id: 'cadastros.fichas',
					nome: 'Fichas para revisar',
					faz: 'Abra uma ficha para conferir, escolher estágio e subgrupo e tocar em "Aprovar e cadastrar", ou em "Descartar".'
				},
				{
					id: 'cadastros.link',
					nome: 'Link da equipe',
					faz: 'O endereço que você manda para quem vai se cadastrar. "Copiar link" e "Mandar no WhatsApp" fazem o envio.'
				},
				{
					id: 'cadastros.criar',
					nome: 'Criar link de cadastro',
					faz: 'Cria o endereço da equipe, que vale até você trocar ou por 30 dias.',
					quando: 'Aparece quando não há link ativo.'
				},
				{
					id: 'cadastros.trocar',
					nome: 'Trocar link e Desativar',
					rotulos: ['Trocar link', 'Desativar'],
					faz: '"Trocar link" cria outro, e o antigo para de funcionar. "Desativar" fecha o cadastro pelo link.',
					quando: 'Aparece quando há um link ativo.'
				},
				{
					id: 'cadastros.outside',
					nome: 'Edições do Outside',
					faz: 'A lista que a pessoa vê ao dizer como chegou na equipe. "Adicionar edição" inclui mais uma, com ano e nome.'
				},
				{
					id: 'cadastros.regioes',
					nome: 'Onde as pessoas moram',
					faz: 'Conta as pessoas por bairro, pelo CEP. Ajuda a escolher um local perto de todo mundo.',
					quando: 'Aparece quando alguém informou o CEP.'
				}
			]
		},
		{
			id: 'pessoas.ficha',
			nome: 'Ficha da pessoa',
			resumo: 'Tudo sobre uma pessoa em uma página só, com o que você pode mudar.',
			rota: PESSOA,
			quando: 'Abre quando há outra pessoa no cadastro.',
			botoes: [
				{
					id: 'ficha.caminhada',
					se: 'person.update',
					nome: 'Caminhada',
					faz: [
						{
							se: 'rbac.manage',
							texto:
								'Passa a pessoa para outro estágio. "Membro Eagles" já libera o acesso de membro. O motivo, se houver, fica no histórico.'
						},
						{
							texto:
								'Passa a pessoa de Visitante para Participante recorrente, ou de volta. Tornar alguém membro é com os líderes.'
						}
					],
					quando: [{ seNao: 'rbac.manage', texto: 'Aparece na ficha de quem ainda não é membro.' }]
				},
				{
					id: 'ficha.frequencia',
					nome: 'Frequência',
					faz: 'Em quantos encontros a pessoa esteve nos últimos 3 meses. Só conta encontro com chamada feita.'
				},
				{
					id: 'ficha.entregar',
					se: 'emblem.manage',
					nome: 'Entregar',
					faz: 'Dá à pessoa um emblema da liderança. Tocar em um que ela já tem mostra o motivo e a opção de tirar.',
					quando: 'Aparece quando ainda há emblema para entregar a ela.'
				},
				{
					id: 'ficha.avaliar',
					se: 'person.update',
					nome: 'Avaliar',
					faz: 'Dá as notas de 0 a 10 que formam a carta do Draft: físico, bíblico, mental e coordenação. "Abrir Draft" leva às cartas da equipe.',
					quando: 'Aparece quando a pessoa pode ser avaliada por você.'
				},
				{
					id: 'ficha.subgrupo',
					se: 'group.assign_member',
					nome: 'Mudar para',
					faz: 'Escolha o subgrupo e toque em "Mudar de subgrupo". O motivo é opcional e fica no histórico.',
					quando: 'Aparece quando há outro subgrupo para onde ir.'
				},
				{
					id: 'ficha.editar',
					se: 'person.update',
					nome: 'Editar',
					faz: 'Corrige os dados da ficha: contatos, nascimento, relacionamento, vínculos e observações.',
					quando: 'Aparece quando os dados da pessoa estão liberados para você.'
				},
				{
					id: 'ficha.campos',
					se: 'person.view_sensitive',
					nome: 'Mais sobre a pessoa',
					rotulos: ['Mais sobre'],
					faz: 'As respostas às perguntas que a liderança criou. "Editar" preenche no lugar da pessoa.',
					quando: 'Aparece quando a liderança cria perguntas extras.'
				},
				{
					id: 'ficha.autorizacoes',
					se: 'person.view_sensitive',
					nome: 'Consentimentos (LGPD)',
					faz: 'Registra o que o responsável por um menor autorizou e guarda o termo assinado. "Revogar" apaga o dado, sem volta.',
					quando: 'Aparece na ficha de menor de idade e de quem já tem uma autorização registrada.'
				},
				{
					id: 'ficha.historico',
					nome: 'Histórico',
					faz: 'As mudanças de estágio e de subgrupo da pessoa, com o dia, quem mudou e o motivo.'
				},
				{
					id: 'ficha.cargo',
					se: 'rbac.manage',
					nome: 'Tornar conselheiro',
					rotulos: ['Tornar conselheiro', 'Remover cargo de conselheiro'],
					faz: 'Dá ou tira o cargo na hora. "Alcance do cargo" diz se vale para toda a equipe ou só para o subgrupo. "Papéis e permissões" mostra o que ele libera.',
					quando: 'Aparece na ficha de quem não é líder.'
				},
				{
					id: 'ficha.acesso',
					se: 'account.manage',
					nome: 'Gerenciar acesso',
					faz: 'Abre a conta da pessoa em Administração, com senha, bloqueio e aparelhos.'
				},
				{
					id: 'ficha.remover',
					se: 'person.delete',
					nome: 'Remover do cadastro',
					faz: 'Tira a pessoa das listas e do acesso. Presença, financeiro e histórico ficam guardados, e dá para restaurar.',
					quando: 'Aparece na ficha de quem não é líder.'
				}
			]
		}
	]
};

export const FREQUENCIA: ModuloEscrito = {
	id: 'frequencia',
	href: '/frequencia',
	se: 'attendance.report',
	serve:
		'Mostra quem tem vindo e quem sumiu, a partir das chamadas. Quem não respondeu ao convite nunca conta como falta.',
	pode: [
		'Encontrar quem vale procurar para uma conversa',
		'Ver a presença por mês, por pessoa e por subgrupo',
		'Comparar quem confirmou com quem veio'
	],
	telas: [
		{
			id: 'frequencia.tela',
			nome: 'Frequência',
			resumo: 'O retrato da presença no período que você escolher.',
			rota: '/frequencia',
			botoes: [
				{
					id: 'frequencia.procurar',
					nome: 'Vale procurar',
					faz: 'Quem pede uma conversa: visitantes que vieram 3 vezes ou mais e quem não veio nenhuma vez nos últimos 60 dias.',
					quando: 'Aparece quando há alguém para procurar.'
				},
				{
					id: 'frequencia.encontros',
					nome: 'Encontros',
					alvo: '.filtro-escopo',
					faz: 'Escolhe o que entra na conta: um tipo de encontro, todos os eventos da equipe ou um subgrupo.'
				},
				{
					id: 'frequencia.periodo',
					nome: 'Período',
					alvo: '.filtros [role="radiogroup"]',
					faz: 'Muda a janela da conta: 30 dias, 3 meses ou 12 meses. A tela toda se refaz.'
				},
				{
					id: 'frequencia.indicadores',
					nome: 'Os quatro números',
					alvo: '.indicadores',
					faz: 'Presença média, chamadas feitas, pessoas por encontro e quantos dos que confirmaram vieram mesmo.'
				},
				{
					id: 'frequencia.mes',
					nome: 'Presença por mês',
					alvo: 'main .grafico',
					faz: 'Uma coluna por mês. Toque em uma para ver o número dela, ou em "Ver em tabela" para ler tudo em linhas.',
					quando: 'Aparece quando há chamada feita no período.'
				},
				{
					id: 'frequencia.membros',
					nome: 'Membros ativos',
					rotulos: ['Membros ativos', 'Integrantes'],
					faz: 'A presença de cada pessoa, em ordem alfabética. Toque no nome para ver a caminhada dela.',
					quando: 'Aparece quando há chamada feita no período.'
				},
				{
					id: 'frequencia.subgrupos',
					nome: 'Encontros por subgrupo',
					faz: 'A presença de cada subgrupo. Toque em um para a tela mostrar só ele.',
					quando: 'Aparece quando os subgrupos têm encontros com chamada.'
				}
			]
		}
	]
};

export const EMBLEMAS: ModuloEscrito = {
	id: 'emblemas',
	href: '/emblemas',
	se: 'emblem.manage',
	serve:
		'Cuida dos emblemas que a equipe pode ganhar: os que o app entrega sozinho e os que a liderança entrega.',
	pode: [
		'Criar um emblema, com símbolo, forma e cor',
		'Entregar um emblema a uma ou a várias pessoas',
		'Ver quem já ganhou cada um',
		'Parar de entregar ou apagar um emblema'
	],
	telas: [
		{
			id: 'emblemas.tela',
			nome: 'Emblemas',
			resumo: 'Os emblemas da equipe, separados por quem entrega.',
			rota: '/emblemas',
			botoes: [
				{
					id: 'emblemas.novo',
					nome: 'Novo emblema',
					faz: 'Abre a criação: nome, símbolo, forma e cor. Em "Quem entrega", você escolhe a liderança ou o app, sozinho.'
				},
				{
					id: 'emblemas.app',
					nome: 'O app entrega sozinho',
					faz: 'Emblemas ligados a uma ação, como completar o perfil. O app confere e entrega na hora.',
					quando: 'Aparece quando há emblemas assim.'
				},
				{
					id: 'emblemas.lideranca',
					nome: 'A liderança entrega',
					faz: 'Emblemas para o que acontece fora do app. Toque em um para entregar, ver quem tem ou editar.',
					quando: 'Aparece quando há emblemas assim.'
				}
			]
		},
		{
			id: 'emblemas.pagina',
			nome: 'Página do emblema',
			resumo: 'Um emblema de perto: como se ganha, quem já tem e o que dá para fazer com ele.',
			rota: { de: 'emblema' },
			quando: 'Abre quando há um emblema em uso.',
			botoes: [
				{
					id: 'emblema.entregar',
					nome: 'Entregar',
					faz: 'Escolha uma ou várias pessoas e, se quiser, escreva o motivo: quem recebe lê junto com o emblema.',
					quando: 'Aparece enquanto o emblema está em uso.'
				},
				{
					id: 'emblema.editar',
					nome: 'Editar',
					faz: 'Muda o nome, o desenho, a cor e como se ganha.',
					quando: CUIDA_DA_EQUIPE
				},
				{
					id: 'emblema.quem-tem',
					nome: 'Quem tem',
					faz: 'Quem já ganhou, com o dia, o motivo e quem entregou. "Tirar" desfaz uma entrega da liderança.'
				},
				{
					id: 'emblema.parar',
					nome: 'Parar de entregar',
					rotulos: ['Parar de entregar', 'Voltar a entregar'],
					faz: 'Ninguém mais ganha o emblema, e quem tem continua com ele. "Voltar a entregar" desfaz.',
					quando: CUIDA_DA_EQUIPE
				},
				{
					id: 'emblema.apagar',
					nome: 'Apagar',
					faz: 'Apaga o emblema e o tira do perfil de quem tem. Não dá para desfazer, e o app pergunta antes.',
					quando: CUIDA_DA_EQUIPE
				}
			]
		}
	]
};

export const FINANCEIRO: ModuloEscrito = {
	id: 'financeiro',
	href: '/financeiro',
	serve: [
		{
			se: VE_O_CAIXA,
			texto:
				'Registra o que entra e o que sai do caixa da equipe, a contribuição de cada mês e o resultado dos eventos.'
		},
		{ texto: 'Mostra as suas contribuições e o que foi lançado no seu nome.' }
	],
	pode: [
		{ se: VE_O_CAIXA, texto: 'Ver o saldo, o mês e o resultado de cada evento' },
		{ se: 'finance.create', texto: 'Lançar entradas, saídas, vendas e contribuições' },
		{ se: VE_O_CAIXA, texto: 'Mandar o resumo no WhatsApp e exportar a planilha' },
		{
			se: DECIDE_DESPESA,
			texto: 'Aprovar ou rejeitar despesas, quando a aprovação está ligada'
		},
		{ se: 'finance.reverse', texto: 'Estornar um lançamento errado' },
		{ se: GERE_O_CAIXA, texto: 'Cuidar das contas, das categorias e da contribuição mensal' },
		{ seNao: VE_O_CAIXA, texto: 'Acompanhar a sua contribuição, se você participa dela' },
		{ seNao: VE_O_CAIXA, texto: 'Ver os lançamentos que estão no seu nome' },
		{
			seNao: 'finance.create',
			texto: 'Pedir o reembolso de uma despesa, quando a aprovação está ligada'
		}
	],
	comOutros: [
		{
			seNao: VE_O_CAIXA,
			texto: 'O saldo e os lançamentos da equipe ficam com conselheiros e líderes.'
		},
		{
			seNao: GERE_O_CAIXA,
			texto: 'Estornar, cuidar das contas e ligar a contribuição mensal é só com os líderes.'
		}
	],
	telas: [
		{
			id: 'financeiro.painel',
			nome: 'Painel',
			resumo: [
				{
					se: VE_O_CAIXA,
					texto: 'O dinheiro da equipe em poucos cartões. Toque em um para abrir.'
				},
				{ texto: 'A sua parte: a contribuição do mês e o que foi lançado no seu nome.' }
			],
			rota: '/financeiro',
			botoes: [
				{
					id: 'financeiro.ajustes',
					se: GERE_O_CAIXA,
					nome: 'Ajustes',
					faz: 'Abre o que se configura uma vez: saldo inicial, contas, contribuição mensal, categorias e aprovação.'
				},
				{
					id: 'financeiro.comecar',
					se: GERE_O_CAIXA,
					nome: 'Comece pelo saldo de hoje',
					faz: 'Leva aos Ajustes para informar quanto há em cada conta antes do primeiro lançamento.',
					quando: 'Aparece enquanto não há nenhum lançamento.'
				},
				{
					id: 'financeiro.saldo',
					se: VE_O_CAIXA,
					nome: 'Saldo',
					alvo: '.cartao-saldo',
					rotulos: ['Saldo'],
					faz: 'Quanto a equipe tem hoje, somando todas as contas. Embaixo, o valor de cada uma.'
				},
				{
					id: 'financeiro.contribuicao',
					nome: 'Contribuição do mês',
					rotulos: ['Contribuições de', 'Sua contribuição de'],
					faz: [
						{
							se: VE_O_CAIXA,
							texto: 'Quantas pessoas já contribuíram neste mês e quantas estão em atraso.'
						},
						{
							texto: 'Diz se a sua contribuição do mês está em dia. Toque para ver os outros meses.'
						}
					],
					quando: [
						{ se: VE_O_CAIXA, texto: 'Aparece quando a contribuição mensal está ligada.' },
						{ texto: 'Aparece quando você está na lista da contribuição mensal.' }
					]
				},
				{
					id: 'financeiro.evento',
					se: VE_O_CAIXA,
					nome: 'Resultado do último evento',
					alvo: '.grade-painel a[href^="/financeiro/eventos/"]',
					faz: 'O que entrou, o que saiu e quanto sobrou no evento mais novo. Toque para lançar uma venda ou um gasto nele.',
					quando: 'Aparece quando um evento tem lançamentos.'
				},
				{
					id: 'financeiro.mes',
					nome: 'Lançamentos do mês',
					rotulos: ['Lançamentos', 'Seus lançamentos'],
					faz: [
						{
							se: VE_O_CAIXA,
							texto: 'Quantos lançamentos o mês tem, com o total que entrou e o que saiu.'
						},
						{ texto: 'O que foi lançado no seu nome neste mês. Toque para ver um por um.' }
					]
				},
				{
					id: 'financeiro.aprovacoes',
					se: DECIDE_DESPESA,
					nome: 'Aprovações',
					faz: 'Diz quantas despesas esperam a sua decisão e leva até elas.',
					quando: 'Aparece quando a aprovação de despesas está ligada.'
				},
				{
					id: 'financeiro.lancar',
					se: 'finance.create',
					nome: 'Novo lançamento',
					alvo: 'button.lancar',
					rotulos: ['Novo lançamento'],
					faz: 'Abre a folha para registrar entrada, saída ou dinheiro que passou de uma conta para outra.'
				},
				{
					id: 'financeiro.reembolso',
					se: 'finance.request',
					seNao: 'finance.create',
					nome: 'Pedir reembolso',
					alvo: 'button.lancar',
					rotulos: ['Pedir reembolso'],
					faz: 'Registra uma despesa que você pagou pela equipe, com o comprovante. O pedido segue para aprovação.',
					quando: 'Aparece quando a aprovação de despesas está ligada.'
				}
			]
		},
		{
			id: 'financeiro.lancamentos',
			nome: 'Lançamentos',
			resumo: [
				{ se: VE_O_CAIXA, texto: 'O livro-caixa do mês, dia por dia.' },
				{ texto: 'O que foi lançado no seu nome, mês a mês.' }
			],
			rota: '/financeiro/lancamentos',
			botoes: [
				{
					id: 'lancamentos.mes',
					nome: 'Mês anterior e Próximo mês',
					rotulos: ['Mês anterior:', 'Próximo mês:'],
					faz: 'Trocam o mês que está na tela.'
				},
				{
					id: 'lancamentos.filtros',
					nome: 'Filtros',
					faz: 'Mostra só o que interessa: por tipo, categoria, responsável, evento ou subgrupo.',
					quando: 'Aparece depois que o mês carrega.'
				},
				{
					id: 'lancamentos.resumo',
					se: VE_O_CAIXA,
					nome: 'Resumo para o WhatsApp',
					faz: 'Abre o WhatsApp com a prestação de contas do mês pronta para enviar.',
					quando: 'Aparece depois que o mês carrega.'
				},
				{
					id: 'lancamentos.csv',
					nome: 'Exportar CSV',
					faz: 'Baixa o mês em uma planilha, com os filtros que estiverem ligados.',
					quando: 'Aparece depois que o mês carrega.'
				},
				{
					id: 'lancamentos.comprovante',
					nome: 'Ver comprovante',
					faz: 'Abre o comprovante que foi anexado à despesa.',
					quando: 'Aparece no lançamento que tem comprovante.'
				},
				{
					id: 'lancamentos.estornar',
					se: 'finance.reverse',
					nome: 'Estornar',
					faz: 'Corrige um erro sem apagar nada: entra um lançamento ao contrário, com o motivo que você escrever.',
					quando: 'Aparece em cada lançamento que pode ser estornado.'
				}
			]
		},
		{
			id: 'financeiro.contribuicoes',
			nome: 'Contribuições',
			resumo: [
				{ se: VE_O_CAIXA, texto: 'Quem contribui todo mês e como está cada pessoa.' },
				{ texto: 'A sua contribuição, mês a mês.' }
			],
			rota: '/financeiro/contribuicoes',
			botoes: [
				{
					id: 'contribuicoes.incluir',
					se: GERE_O_CAIXA,
					nome: 'Incluir pessoa',
					faz: 'Põe alguém na contribuição mensal e diz a partir de que mês vale.',
					quando: 'Aparece quando a contribuição mensal está ligada.'
				},
				{
					id: 'contribuicoes.mes',
					nome: 'Mês anterior e Próximo mês',
					rotulos: ['Mês anterior:', 'Próximo mês:', 'Ano anterior:', 'Próximo ano:'],
					faz: [
						{
							se: 'finance.create',
							texto:
								'Trocam o mês da tela, para conferir um anterior ou registrar quem pagou atrasado.'
						},
						{ texto: 'Trocam o mês da tela, para você ver como estava a contribuição.' }
					]
				},
				{
					id: 'contribuicoes.ver',
					nome: 'Mês e Ano',
					rotulos: ['Mês', 'Ano'],
					dentro: '.tela-contribuicoes [aria-label="Ver"]',
					faz: '"Mês" mostra a situação de agora. "Ano" abre uma grade com os doze meses de uma vez.'
				},
				{
					id: 'contribuicoes.registrar',
					se: 'finance.create',
					nome: 'Uma pessoa da lista',
					alvo: '.linha-contribuinte.tocavel',
					faz: 'Abre o lançamento com o nome e o mês já preenchidos. Falta só conferir o valor e salvar.',
					quando: 'Aparece quando a contribuição mensal está ligada.'
				},
				{
					id: 'contribuicoes.linha',
					se: GERE_O_CAIXA,
					nome: 'Mudar início e Tirar da lista',
					rotulos: ['Mudar início', 'Tirar da lista'],
					faz: '"Mudar início" corrige o mês em que a pessoa começou. "Tirar da lista" encerra; o que já foi pago fica.',
					quando: 'Aparece em cada pessoa da contribuição mensal.'
				},
				{
					id: 'contribuicoes.ligar',
					se: GERE_O_CAIXA,
					nome: 'Ligar nos Ajustes',
					faz: 'Leva aos Ajustes, onde a contribuição mensal ganha valor e categoria.',
					quando: 'Aparece enquanto a contribuição mensal está desligada.'
				}
			]
		},
		{
			id: 'financeiro.eventos',
			se: VE_O_CAIXA,
			nome: 'Resultado por evento',
			resumo: 'Cada evento com o que entrou, o que saiu e o que sobrou.',
			rota: '/financeiro/eventos',
			botoes: [
				{
					id: 'resultado.evento',
					nome: 'Um evento da lista',
					alvo: 'main li a[href^="/financeiro/eventos/"]',
					faz: 'Abre as contas daquele evento. Lá dentro, "Lançar venda" e "Lançar gasto" já saem ligados a ele.',
					quando: 'Aparece quando um evento tem lançamentos.'
				}
			]
		},
		{
			id: 'financeiro.fila',
			se: DECIDE_DESPESA,
			nome: 'Aprovações',
			resumo: 'As despesas que esperam a sua decisão antes de entrar no saldo.',
			rota: '/financeiro/aprovacoes',
			botoes: [
				{
					id: 'aprovacoes.aprovar',
					nome: 'Aprovar',
					rotulos: ['Aprovar', 'Aprovar e enviar à liderança'],
					faz: 'Aceita a despesa. Quando ainda falta a liderança, o pedido segue para ela; senão, entra no saldo.',
					quando: 'Aparece quando uma despesa espera a sua decisão.'
				},
				{
					id: 'aprovacoes.rejeitar',
					nome: 'Rejeitar',
					faz: 'Recusa a despesa e pede o motivo, para quem lançou saber o que houve.',
					quando: 'Aparece quando uma despesa espera a sua decisão.'
				}
			]
		},
		{
			id: 'financeiro.config',
			se: GERE_O_CAIXA,
			nome: 'Ajustes',
			resumo: 'O que se configura uma vez e vale para o caixa todo.',
			rota: '/financeiro/ajustes',
			botoes: [
				{
					id: 'ajustes.saldo',
					nome: 'Lançar saldo inicial',
					faz: 'Informa quanto há na conta hoje. É o ponto de partida; depois disso, vale o que for lançado.',
					quando: 'Aparece na conta que ainda não tem saldo inicial.'
				},
				{
					id: 'ajustes.contas',
					nome: 'Criar conta',
					rotulos: ['Criar conta', 'Renomear', 'Desativar'],
					faz: 'Cadastra um lugar em que há dinheiro: banco ou espécie. Dá para renomear, e desativar quando não se usa mais.'
				},
				{
					id: 'ajustes.contribuicao',
					nome: 'Ligar contribuição mensal',
					rotulos: ['Ligar contribuição mensal', 'Salvar contribuição mensal'],
					faz: 'Diz a categoria e o mês em que começa. Líderes e conselheiros entram na lista de quem contribui, e você inclui mais pessoas.'
				},
				{
					id: 'ajustes.minimo',
					nome: 'Salvar mínimo',
					faz: 'Diz o valor mínimo por mês, para todos ou por papel.',
					quando: 'Aparece quando a contribuição mensal está ligada.'
				},
				{
					id: 'ajustes.categoria',
					nome: 'Criar categoria',
					faz: 'Acrescenta uma categoria de entrada ou de saída, usada nos lançamentos e nos filtros.'
				},
				{
					id: 'ajustes.etapas',
					se: 'settings.manage',
					nome: 'Salvar etapas',
					faz: 'Define a partir de que valor uma despesa passa pelo conselheiro e pela liderança.'
				}
			]
		}
	]
};

export const ASSISTENTE: ModuloEscrito = {
	id: 'assistente',
	href: '/assistente',
	serve: `O ${NOME_DO_ASSISTENTE} responde sobre o app, a Bíblia e a equipe, por texto ou por voz. Também adianta tarefas, sempre com a sua confirmação.`,
	pode: [
		'Perguntar sobre a agenda, as suas escalas, a Bíblia e o próprio app',
		'Pedir para confirmar presença ou concluir uma tarefa',
		{
			se: ['event.manage', 'responsibility.manage'],
			texto: 'Pedir para criar encontro, tarefa e escala'
		},
		'Escrever o rascunho de um aviso e resumir uma ata',
		{
			se: ['ai.use_analytics', 'ai.use_finance'],
			texto: 'Pedir uma análise da equipe e decidir o que fazer com ela'
		}
	],
	telas: [
		{
			id: 'assistente.tela',
			nome: 'Conversa',
			resumo: `A conversa com o ${NOME_DO_ASSISTENTE}. Ela não fica guardada: some quando você fecha o app.`,
			rota: '/assistente',
			botoes: [
				{
					id: 'assistente.nova',
					nome: 'Nova conversa',
					faz: 'Limpa o que está na tela e começa outra conversa.',
					quando: 'Aparece depois da primeira mensagem.'
				},
				{
					id: 'assistente.sugestoes',
					nome: 'Sugestões de pergunta',
					alvo: '[aria-label="Sugestões de pergunta"]',
					faz: 'Perguntas prontas para começar. Toque em uma e ela já vai.',
					quando: 'Aparece no começo da conversa.'
				},
				{
					id: 'assistente.redigir',
					nome: 'Redigir aviso',
					faz: 'Você diz o tema e o que não pode faltar. Sai um rascunho para o app e outro para o WhatsApp.',
					quando: `Aparece quando o ${NOME_DO_ASSISTENTE} está ligado.`
				},
				{
					id: 'assistente.ata',
					nome: 'Resumir ata',
					faz: 'Cole as anotações da reunião e receba as decisões separadas das tarefas, com quem fica com cada uma.',
					quando: `Aparece quando o ${NOME_DO_ASSISTENTE} está ligado.`
				},
				{
					id: 'assistente.analises',
					se: ['ai.use_analytics', 'ai.use_finance'],
					nome: 'Análises',
					faz: 'Olha os dados da equipe e aponta quem precisa de atenção. Cada análise vira uma sugestão para você decidir.',
					quando: `Aparece quando o ${NOME_DO_ASSISTENTE} está ligado.`
				},
				{
					id: 'assistente.pendentes',
					se: ['ai.use_analytics', 'ai.use_finance'],
					nome: 'Sugestões pendentes',
					faz: 'O que as análises propuseram. Nada muda na equipe antes de você aceitar.',
					quando: `Aparece quando o ${NOME_DO_ASSISTENTE} está ligado.`
				},
				{
					id: 'assistente.mensagem',
					nome: 'Mensagem',
					faz: [
						{
							se: 'event.manage',
							texto:
								'Escreva como falaria com alguém da equipe: uma pergunta sobre a agenda ou um pedido, como criar um encontro.'
						},
						{
							texto:
								'Escreva como falaria com alguém da equipe: uma pergunta sobre a agenda ou um pedido, como dizer que você vai.'
						}
					],
					quando: `Aparece quando o ${NOME_DO_ASSISTENTE} está ligado.`
				},
				{
					id: 'assistente.falar',
					nome: 'Falar',
					faz: 'Grava a sua voz e passa para texto. Toque em "Pronto" quando terminar de falar.',
					quando: 'Aparece quando o aparelho tem microfone.'
				},
				{
					id: 'assistente.enviar',
					nome: 'Enviar',
					rotulos: ['Enviar', 'Parar'],
					faz: `Manda a mensagem. Se for um pedido, o ${NOME_DO_ASSISTENTE} monta um cartão, e só vale depois que você confirma.`,
					quando: `Aparece quando o ${NOME_DO_ASSISTENTE} está ligado.`
				}
			]
		}
	]
};
