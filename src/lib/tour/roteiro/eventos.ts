import { NOME_DO_ASSISTENTE } from '$shared/assistente';
import type { ModuloEscrito } from './tipos';

/** Quem lidera um encontro vê a página dele em abas. */
const LIDERA = [
	'event.manage',
	'responsibility.manage',
	'attendance.record',
	'attendance.report'
] as const;

const ENCONTRO = { de: 'encontro' } as const;
const SEM_ENCONTRO = 'Abre quando há um encontro na agenda.';

export const EVENTOS: ModuloEscrito = {
	id: 'eventos',
	href: '/eventos',
	serve:
		'É a agenda da equipe: PGs, jogos, viagens e tudo o que vocês marcam. Cada encontro tem a sua página.',
	pode: [
		'Ver a agenda em lista, por mês ou por semana, com os feriados',
		'Responder se você vai e mudar de ideia até o encontro terminar',
		'Compartilhar o convite, abrir o mapa e salvar o encontro na sua agenda',
		'Ver e enviar fotos e vídeos dos encontros em que você esteve',
		{ se: 'event.manage', texto: 'Marcar, repetir, editar, duplicar e cancelar encontros' },
		{ se: 'attendance.record', texto: 'Cuidar da escala, das respostas e da chamada' }
	],
	comOutros: [
		{
			seNao: 'event.manage',
			texto:
				'Marcar e cancelar encontros, montar a escala e fazer a chamada é com conselheiros e líderes.'
		}
	],
	telas: [
		{
			id: 'eventos.agenda',
			nome: 'Agenda',
			resumo: 'Os próximos encontros em lista. A cor de cada um vem do tipo dele.',
			rota: '/eventos',
			aba: { tipo: 'segmento', valor: 'lista' },
			botoes: [
				{
					id: 'eventos.novo',
					se: 'event.manage',
					nome: 'Novo evento',
					faz: 'Abre o cadastro de um encontro, com o dia, o lugar e quem participa. O tour passa por ele logo adiante.'
				},
				{
					id: 'eventos.tipos',
					se: 'event.manage',
					nome: 'Tipos de evento',
					faz: 'Abre a lista de tipos, como PG, Outside e viagem. É o tipo que dá a cor do encontro na agenda.'
				},
				{
					id: 'eventos.visao',
					nome: 'Lista, Mês e Semana',
					alvo: '[aria-label="Modo de visualização da agenda"]',
					rotulos: ['Lista', 'Mês', 'Semana'],
					faz: [
						{
							se: 'person.view',
							texto:
								'Trocam o jeito de ver a agenda. Em Mês e Semana aparecem também os feriados e os aniversários.'
						},
						{
							texto: 'Trocam o jeito de ver a agenda. Em Mês e Semana aparecem também os feriados.'
						}
					]
				},
				{
					id: 'eventos.filtro',
					nome: 'Filtro por tipo',
					alvo: '.filtros-tipo',
					faz: 'Mostra só os encontros do tipo que você tocar. "Todos" volta a mostrar a agenda inteira.',
					quando: 'Aparece quando há tipos de evento cadastrados.'
				},
				{
					id: 'eventos.cartao',
					nome: 'Um encontro da lista',
					alvo: 'a.evento-item',
					faz: 'Abre a página do encontro, onde você responde e vê o convite, o mapa e as fotos.',
					quando: 'Aparece quando há encontros marcados.'
				},
				{
					id: 'eventos.anteriores',
					nome: 'Encontros anteriores',
					faz: 'Abre a lista dos que já passaram. É por ali que se volta às fotos de um encontro antigo.',
					quando: 'Aparece quando algum encontro já passou.'
				}
			]
		},
		{
			id: 'eventos.calendario',
			nome: 'Calendário',
			resumo: 'O mês inteiro, com um ponto na cor de cada encontro e os feriados marcados.',
			rota: '/eventos',
			aba: { tipo: 'segmento', valor: 'mes' },
			alvo: '.calendario',
			botoes: [
				{
					id: 'calendario.meses',
					nome: 'Mês anterior e Próximo mês',
					rotulos: ['Mês anterior', 'Próximo mês'],
					faz: 'Andam um mês para trás ou para a frente. Na visão da semana, andam de semana em semana.'
				},
				{
					id: 'calendario.hoje',
					nome: 'Hoje',
					dentro: '.calendario',
					faz: 'Volta para o mês atual, com o dia de hoje já escolhido.'
				},
				{
					id: 'calendario.dia',
					nome: 'Um dia do calendário',
					alvo: '.grade-mes .dia.hoje, .grade-mes .dia',
					faz: [
						{
							se: 'person.view',
							texto: 'Mostra logo abaixo o que há naquele dia: encontros, feriado e aniversários.'
						},
						{ texto: 'Mostra logo abaixo o que há naquele dia: encontros e feriado.' }
					]
				},
				{
					id: 'calendario.feriados',
					nome: 'Feriados do ano',
					rotulos: ['Feriados de'],
					faz: 'Abre a lista do ano, com os feriados nacionais e os pontos facultativos. Toque em um para ir ao dia dele.'
				}
			]
		},
		{
			id: 'eventos.encontro',
			nome: 'Página do encontro',
			resumo:
				'Tudo sobre um encontro em um lugar só. O tour abre o próximo da sua agenda como exemplo.',
			rota: ENCONTRO,
			aba: { tipo: 'aba', valor: 'encontro' },
			alvo: '.cabecalho-evento',
			quando: SEM_ENCONTRO,
			botoes: [
				{
					id: 'encontro.mapa',
					nome: 'Abrir no Maps',
					faz: 'Abre o lugar no Google Maps, em outra aba, para você traçar o caminho até lá.',
					quando: 'Aparece quando o encontro tem um lugar.'
				},
				{
					id: 'encontro.convidar',
					nome: 'Enviar convite',
					faz: 'Compartilha o texto e a arte do convite pelo WhatsApp ou por outro app do aparelho.'
				},
				{
					id: 'encontro.agenda',
					nome: 'Salvar na agenda',
					faz: 'Põe o encontro no Google Agenda ou baixa um arquivo que o calendário do aparelho abre.'
				},
				{
					id: 'encontro.editar',
					se: 'event.manage',
					nome: 'Editar',
					dentro: '.acoes-topo',
					faz: 'Muda o dia, o lugar, o público e o resto. Num encontro que se repete, vale só para este ou também para os próximos.'
				},
				{
					id: 'encontro.duplicar',
					se: 'event.manage',
					nome: 'Duplicar',
					dentro: '.acoes-topo',
					faz: 'Abre um encontro novo já preenchido com os dados deste. Você confere, acerta o dia e cria.'
				},
				{
					id: 'encontro.cancelar',
					se: 'event.manage',
					nome: 'Cancelar evento',
					rotulos: ['Cancelar evento', 'Reativar evento'],
					dentro: '.acoes-topo',
					faz: 'Pergunta antes, e o motivo é opcional e aparece para todos. As respostas ficam guardadas, e "Reativar evento" desfaz.'
				},
				{
					id: 'encontro.avise',
					se: 'event.manage',
					nome: 'Avise o grupo',
					faz: 'Traz pronto o recado do que mudou, para você enviar no WhatsApp ou copiar.',
					quando: 'Aparece depois que você muda ou cancela o encontro.'
				},
				{
					id: 'encontro.participar',
					nome: 'Sua participação',
					alvo: '.bloco-rsvp',
					rotulos: ['Sua participação'],
					faz: 'Escolha uma resposta, escreva uma observação se quiser e confirme. Dá para alterar até o encontro terminar.',
					quando: 'Aparece quando o encontro pede confirmação.'
				},
				{
					id: 'encontro.posso',
					se: 'responsibility.view',
					nome: 'Posso e Não posso',
					alvo: '[aria-label="Suas funções neste encontro"]',
					rotulos: ['Posso', 'Não posso'],
					faz: 'Dizem se você pode cumprir a sua função neste encontro. O motivo é opcional, e quem cuida da escala fica sabendo.',
					quando: 'Aparece quando você está na escala deste encontro.'
				},
				{
					id: 'encontro.checkin',
					seNao: 'attendance.record',
					nome: 'Confirmar check-in',
					faz: 'Registra a sua presença com o QR Code ou o código do encontro. É opcional: a liderança também marca pela chamada.',
					quando: 'Aparece quando a liderança liga o check-in por QR Code.'
				},
				{
					id: 'encontro.funcoes',
					se: 'responsibility.view',
					seNao: LIDERA,
					nome: 'Quem faz o quê',
					alvo: '.categorias-secao',
					faz: 'Mostra quem cuida de cada parte do encontro. O que ainda está sem ninguém aparece como "A definir".',
					quando: 'Aparece quando o tipo do encontro tem funções fixas.'
				},
				{
					id: 'encontro.copiar-convite',
					nome: 'Copiar texto',
					faz: 'Copia o convite pronto, com o dia, a hora e o lugar, para você colar onde quiser.'
				},
				{
					id: 'encontro.arte',
					se: 'event.manage',
					nome: 'Escolher arte',
					rotulos: ['Escolher arte', 'Trocar arte'],
					faz: 'Põe uma imagem no convite. Ela vai junto quando alguém toca em "Enviar convite".'
				},
				{
					id: 'encontro.texto',
					se: 'event.manage',
					nome: 'Texto do convite',
					faz: 'Troca o que o convite diz. Sem mexer nele, o texto acompanha sozinho as mudanças do encontro.'
				},
				{
					id: 'encontro.asa',
					se: 'event.manage',
					nome: `Escrever com o ${NOME_DO_ASSISTENTE}`,
					rotulos: [`Escrever com o ${NOME_DO_ASSISTENTE}`, 'Gerar outra versão'],
					faz: `O ${NOME_DO_ASSISTENTE} escreve o convite no tom que você marcar: acolhedor, animado ou direto. Só vale depois de "Salvar texto".`,
					quando: `Aparece quando o ${NOME_DO_ASSISTENTE} está ligado.`
				},
				{
					id: 'encontro.momentos',
					nome: 'Adicionar fotos e vídeos',
					faz: 'Envia os seus registros para todos do encontro verem. O app apaga a localização das fotos antes de guardar.',
					quando: [
						{
							seNao: 'event.manage',
							texto: 'Aparece para quem esteve no encontro ou respondeu que vai.'
						},
						{ texto: 'Aparece enquanto o encontro não está cancelado.' }
					]
				},
				{
					id: 'encontro.anexos',
					nome: 'Anexos',
					faz: [
						{
							se: 'event.manage',
							texto:
								'Guarda roteiro, mapa e orientações: uma imagem, ou um PDF de até 3 MB. "Adicionar anexo" envia, e todos do encontro abrem.'
						},
						{
							texto:
								'Roteiro, mapa e orientações do encontro. "Abrir" mostra na tela, e "Baixar" guarda no aparelho.'
						}
					]
				},
				{
					id: 'encontro.quem-respondeu',
					seNao: LIDERA,
					nome: 'Quem respondeu',
					faz: 'A lista de quem já respondeu e o que cada pessoa disse.'
				}
			]
		},
		{
			id: 'encontro.escala',
			se: LIDERA,
			nome: 'Aba Escala',
			resumo: 'Quem faz o quê neste encontro, e quem já disse se pode.',
			rota: ENCONTRO,
			aba: { tipo: 'aba', valor: 'escala' },
			quando: SEM_ENCONTRO,
			botoes: [
				{
					id: 'encontro.enviar-escala',
					nome: 'Enviar lista no WhatsApp',
					rotulos: ['Enviar lista no WhatsApp', 'Copiar lista', 'Enviar escala no WhatsApp'],
					faz: 'Monta a lista de quem faz o quê e abre o WhatsApp para você escolher o grupo. "Copiar lista" só copia.'
				},
				{
					id: 'encontro.tirar',
					se: 'responsibility.manage',
					nome: 'Remover',
					dentro: '#encontro-painel-escala',
					faz: 'Tira a pessoa daquela função, só neste encontro.',
					quando: 'Aparece ao lado de quem está em uma função fixa.'
				},
				{
					id: 'encontro.pessoa-na-funcao',
					se: 'responsibility.manage',
					nome: 'Pessoa do app e Digitar nome',
					rotulos: ['Pessoa do app', 'Digitar nome'],
					faz: 'Põem alguém na função: uma pessoa cadastrada, que responde se pode, ou só um nome escrito, para quem não usa o app.',
					quando: 'Aparece quando o tipo do encontro tem funções fixas.'
				},
				{
					id: 'encontro.gerenciar-escala',
					se: 'responsibility.manage',
					nome: 'Gerenciar escala',
					faz: 'Abre este encontro no módulo Escalas, onde ficam a sugestão automática e as trocas.'
				}
			]
		},
		{
			id: 'encontro.respostas',
			se: LIDERA,
			nome: 'Aba Respostas',
			resumo: 'Quem falta responder e o que cada pessoa já disse.',
			rota: ENCONTRO,
			aba: { tipo: 'aba', valor: 'respostas' },
			quando: SEM_ENCONTRO,
			botoes: [
				{
					id: 'encontro.lembrar',
					nome: 'Lembrar no WhatsApp',
					rotulos: ['Lembrar no WhatsApp', 'Copiar recado'],
					faz: 'Abre um recado pronto para o grupo, com o link do encontro. Ele diz quantas respostas faltam, sem citar nomes.',
					quando: 'Aparece enquanto alguém ainda não respondeu.'
				},
				{
					id: 'encontro.faltam',
					nome: 'Nomes de quem falta',
					faz: 'Abre a lista de quem ainda não respondeu. Só quem cuida do encontro vê.',
					quando: 'Aparece enquanto alguém ainda não respondeu.'
				},
				{
					id: 'encontro.chamar',
					nome: 'Chamar',
					faz: 'Abre a conversa com aquela pessoa, com o recado já escrito para ela.',
					quando: 'Aparece ao lado de quem falta responder e tem WhatsApp no cadastro.',
					abre: '#encontro-painel-respostas details:not([open]) > summary'
				},
				{
					id: 'encontro.lista-respostas',
					nome: 'Quem respondeu',
					dentro: '#encontro-painel-respostas',
					faz: 'Todas as respostas, com o número de convidados que cada pessoa leva.'
				}
			]
		},
		{
			id: 'encontro.chamada',
			se: ['attendance.record', 'attendance.report'],
			nome: 'Aba Chamada',
			resumo: 'Quem veio de verdade. É daqui que sai a Frequência.',
			rota: ENCONTRO,
			aba: { tipo: 'aba', valor: 'chamada' },
			quando: SEM_ENCONTRO,
			botoes: [
				{
					id: 'encontro.qr',
					se: 'attendance.record',
					nome: 'Gerar QR Code',
					rotulos: ['Gerar QR Code', 'Gerar novo QR Code'],
					faz: 'Cria o código que as pessoas leem com o celular para confirmar a própria presença, com a validade que você escolher.',
					quando: 'Aparece quando os líderes ligam o check-in por QR Code.'
				},
				{
					id: 'encontro.buscar-nome',
					se: 'attendance.record',
					nome: 'Buscar pelo nome',
					faz: 'Acha a pessoa na lista. A busca alcança a equipe toda, inclusive quem não respondeu ao encontro.'
				},
				{
					id: 'encontro.filtro-chamada',
					se: 'attendance.record',
					nome: 'Filtro por subgrupo',
					alvo: '[aria-label="Filtrar por subgrupo"]',
					faz: 'Deixa na lista só as pessoas de um subgrupo, para dividir a chamada com alguém.',
					quando: 'Aparece quando há pessoas de mais de um subgrupo.'
				},
				{
					id: 'encontro.veio',
					se: 'attendance.record',
					nome: 'Veio, Atrasou e Faltou',
					rotulos: ['Veio', 'Atrasou', 'Faltou'],
					dentro: '#encontro-painel-chamada li',
					faz: 'Registram a presença em um toque. Quem atrasou conta como quem veio. "Desfazer" tira o registro.',
					quando: 'Aparece enquanto falta marcar alguém.'
				},
				{
					id: 'encontro.presenca',
					se: 'attendance.report',
					nome: 'Presença efetiva',
					faz: 'Compara quantos confirmaram com quantos vieram, e lista quem mudou de resposta.'
				}
			]
		},
		{
			id: 'eventos.cadastro',
			se: 'event.manage',
			nome: 'Novo evento',
			resumo: 'O cadastro pede pouco: nome, começo e lugar. O resto fica em "Mais opções".',
			rota: '/eventos/novo',
			botoes: [
				{
					id: 'cadastro.nome',
					nome: 'Nome do evento',
					faz: 'É o título que todos veem na agenda, no convite e nos avisos.'
				},
				{
					id: 'cadastro.comeca',
					nome: 'Começa',
					faz: 'O dia e a hora. Se cair em um feriado, o app avisa ali mesmo.'
				},
				{
					id: 'cadastro.local',
					nome: 'Local',
					faz: 'O endereço que vai no convite. Depois do primeiro, os lugares recentes aparecem para tocar.'
				},
				{
					id: 'cadastro.mais',
					nome: 'Mais opções',
					faz: 'Término, CEP, link do mapa, responsável, descrição, quem participa, as respostas possíveis e a repetição por semana, quinzena ou mês.'
				},
				{
					id: 'cadastro.tipo',
					nome: 'Tipo',
					faz: 'Dá a cor na agenda e, em alguns tipos, já traz as funções da escala.',
					quando: 'Aparece em "Mais opções" quando o app já escolheu um.',
					abre: 'details.mais:not([open]) > summary'
				},
				{
					id: 'cadastro.criar',
					nome: 'Criar evento',
					faz: 'Salva e põe o encontro na agenda de quem participa. Dali dá para enviar o convite.'
				},
				{
					id: 'cadastro.voltar',
					nome: 'Voltar sem salvar',
					faz: 'Volta para a agenda sem criar nada. O que você escreveu se perde.'
				}
			]
		},
		{
			id: 'eventos.lista-de-tipos',
			se: 'event.manage',
			nome: 'Tipos de evento',
			resumo: 'Os tipos que aparecem no cadastro de um encontro, cada um com a sua cor.',
			rota: '/eventos/tipos',
			botoes: [
				{
					id: 'tipos.criar',
					nome: 'Criar tipo',
					faz: 'Com o nome e a cor preenchidos, o tipo novo já aparece no cadastro de encontros.'
				},
				{
					id: 'tipos.editar',
					nome: 'Editar e Desativar',
					rotulos: ['Editar', 'Desativar'],
					dentro: '.lista li',
					faz: '"Editar" muda o nome, a cor e a descrição. "Desativar" tira o tipo dos encontros novos sem mexer nos antigos.',
					quando: 'Aparece quando há tipos cadastrados.'
				}
			]
		}
	]
};
