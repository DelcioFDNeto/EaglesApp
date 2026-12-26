import { NOME_DO_ASSISTENTE } from '$shared/assistente';
import type { ModuloEscrito } from './tipos';

const COM_A_CONTA_ABERTA = 'Aparece depois que você toca em uma conta.';
/** Uma conta comum, com acesso: é a que o tour abre para mostrar os botões. */
const UMA_CONTA =
	'li.conta:has(.estado-ativo):not(:has(.marcador)) > button.linha[aria-expanded="false"]';

export const LIDERANCA: ModuloEscrito = {
	id: 'lideranca',
	href: '/lideranca',
	se: 'rbac.manage',
	serve:
		'Cuida dos mandatos: são até 2 líderes, cada um por 2 anos. Aqui se renova, se passa a liderança e se nomeia.',
	pode: [
		'Ver quem lidera e até quando',
		'Renovar o seu mandato quando chega a hora',
		'Indicar quem assume no seu lugar',
		'Nomear alguém quando há uma vaga',
		'Rever os mandatos anteriores'
	],
	telas: [
		{
			id: 'lideranca.tela',
			nome: 'Liderança',
			resumo: 'As duas vagas de liderança, com o período de cada mandato.',
			rota: '/lideranca',
			botoes: [
				{
					id: 'lideranca.mandato',
					nome: 'O mandato de cada líder',
					alvo: '.vagas > li:not(.vaga)',
					faz: 'Mostra o início, o fim e quanto falta. A etiqueta diz se está em dia, com renovação aberta ou vencido.',
					quando: 'Aparece quando há alguém na liderança.'
				},
				{
					id: 'lideranca.renovar',
					nome: 'Renovar por mais 2 anos',
					faz: 'Estende o seu mandato por outro ciclo de 2 anos, sem trocar de acesso.',
					quando: 'Aparece nos 90 dias antes do fim do seu mandato.'
				},
				{
					id: 'lideranca.indicar',
					nome: 'Indicar quem assume',
					faz: 'Você escolhe quem entra e confirma. Na hora, a pessoa vira líder e você volta ao acesso de membro.',
					quando: 'Aparece no seu mandato, ou no de quem já venceu.'
				},
				{
					id: 'lideranca.nomear',
					nome: 'Nomear líder',
					faz: 'Escolha a pessoa e a data de início. Ela já entra como líder; a data só marca o ciclo de 2 anos.',
					quando: 'Aparece quando há uma vaga aberta.'
				},
				{
					id: 'lideranca.anteriores',
					nome: 'Mandatos anteriores',
					faz: 'Quem já liderou pelo app, com o período e como o mandato terminou.',
					quando: 'Aparece depois que um mandato termina.'
				}
			]
		}
	]
};

export const ADMIN: ModuloEscrito = {
	id: 'admin',
	href: '/admin',
	se: ['settings.manage', 'rbac.manage', 'account.manage', 'audit.view'],
	serve:
		'É a sala de máquinas do app: contas de acesso, funções ligadas ou desligadas, papéis e o registro de tudo o que mudou.',
	pode: [
		{ se: 'account.manage', texto: 'Ajudar quem esqueceu a senha ou perdeu o acesso' },
		{ se: 'settings.manage', texto: 'Ligar e desligar funções do app para a equipe' },
		{ se: 'settings.manage', texto: 'Definir os estágios da caminhada e os campos do cadastro' },
		{ se: 'rbac.manage', texto: 'Dizer o que cada papel pode fazer e quem tem cada um' },
		'Consultar quem mudou o quê, e quando'
	],
	telas: [
		{
			id: 'admin.contas',
			se: 'account.manage',
			nome: 'Aba Contas',
			resumo: 'O acesso de cada pessoa ao app. Toque em uma conta para ver o que dá para resolver.',
			rota: '/admin',
			aba: { tipo: 'aba', valor: 'contas' },
			botoes: [
				{
					id: 'contas.filtros',
					nome: 'Filtros por situação',
					alvo: '[aria-label="Filtrar por estado do acesso"]',
					faz: 'Mostram só as contas de um tipo: com acesso, com convite enviado, bloqueadas ou que pediram senha nova.'
				},
				{
					id: 'contas.buscar',
					nome: 'Buscar',
					faz: 'Acha a conta pelo nome, subgrupo, telefone ou e-mail.'
				},
				{
					id: 'contas.conta',
					nome: 'Uma conta da lista',
					alvo: 'li.conta > button.linha',
					faz: 'Abre os detalhes: situação, último acesso, aparelhos e os botões de senha e de acesso.'
				},
				{
					id: 'contas.link-senha',
					nome: 'Enviar link no WhatsApp',
					rotulos: ['Enviar link no WhatsApp', 'Gerar link de nova senha'],
					faz: 'Cria um link para a pessoa escolher a própria senha. É o caminho mais seguro: você não fica sabendo qual é.',
					quando: COM_A_CONTA_ABERTA,
					abre: UMA_CONTA
				},
				{
					id: 'contas.provisoria',
					nome: 'Definir senha provisória',
					faz: 'Cria uma senha para você passar à pessoa. No primeiro acesso, o app pede que ela troque.',
					quando: COM_A_CONTA_ABERTA,
					abre: UMA_CONTA
				},
				{
					id: 'contas.desbloquear',
					nome: 'Desbloquear',
					faz: 'Libera a conta que travou depois de várias senhas erradas.',
					quando: 'Aparece na conta que errou a senha há pouco ou está bloqueada.'
				},
				{
					id: 'contas.aparelhos',
					nome: 'Desconectar aparelhos',
					faz: 'Encerra o acesso em todos os aparelhos da pessoa. Ela entra de novo com a senha.',
					quando: 'Aparece na conta que está aberta em algum aparelho.',
					abre: UMA_CONTA
				},
				{
					id: 'contas.contato',
					nome: 'Trocar contato de login',
					faz: 'Muda o telefone ou o e-mail com que a pessoa entra no app.',
					quando: COM_A_CONTA_ABERTA,
					abre: UMA_CONTA
				},
				{
					id: 'contas.desativar',
					nome: 'Desativar acesso',
					rotulos: ['Desativar acesso', 'Reativar acesso'],
					faz: 'Impede a pessoa de entrar, sem tirar nada do cadastro. "Reativar acesso" desfaz.',
					quando: COM_A_CONTA_ABERTA,
					abre: UMA_CONTA
				},
				{
					id: 'contas.remover',
					nome: 'Remover acesso',
					faz: 'Apaga a conta de login. A pessoa continua no cadastro e volta com um convite novo.',
					quando: COM_A_CONTA_ABERTA,
					abre: UMA_CONTA
				},
				{
					id: 'contas.pedido',
					nome: 'Dispensar pedido',
					faz: 'Tira o aviso de quem pediu senha nova, se já foi resolvido de outro jeito.',
					quando: 'Aparece na conta de quem pediu senha nova.'
				},
				{
					id: 'contas.removidas',
					nome: 'Pessoas removidas',
					faz: 'Quem saiu do cadastro, com o dia e o motivo. "Restaurar" traz a pessoa de volta.',
					quando: 'Aparece quando alguém foi removido do cadastro.'
				}
			]
		},
		{
			id: 'admin.flags',
			se: ['settings.manage', 'rbac.manage', 'audit.view'],
			nome: 'Aba Funcionalidades',
			resumo: 'Chaves que ligam partes do app para todo mundo. Todas começam desligadas.',
			rota: '/admin',
			aba: { tipo: 'aba', valor: 'flags' },
			botoes: [
				{
					id: 'flags.checkin',
					nome: 'Check-in por QR Code',
					alvo: '[aria-label="Alternar Check-in por QR Code"]',
					faz: 'Na chamada do encontro, libera um QR Code que cada pessoa lê para marcar a própria presença.'
				},
				{
					id: 'flags.despesas',
					nome: 'Aprovação de despesas',
					alvo: '[aria-label="Alternar Aprovação de despesas"]',
					faz: 'Faz a despesa esperar aprovação antes de entrar no saldo e libera o pedido de reembolso para os membros.'
				},
				{
					id: 'flags.notificacoes',
					nome: 'Notificações e lembretes',
					alvo: '[aria-label="Alternar Notificações e lembretes"]',
					faz: 'Liga os lembretes automáticos e os avisos de mudança, sempre respeitando o que cada pessoa escolheu receber.'
				},
				{
					id: 'flags.assistente',
					nome: `${NOME_DO_ASSISTENTE} (assistente de IA)`,
					alvo: `[aria-label="Alternar ${NOME_DO_ASSISTENTE} (assistente de IA)"]`,
					faz: `Liga o ${NOME_DO_ASSISTENTE} para a equipe. Ele só mostra a cada pessoa o que ela já pode ver.`
				},
				{
					id: 'flags.campos',
					nome: 'Campos personalizados do cadastro',
					alvo: '[aria-label="Alternar Campos personalizados do cadastro"]',
					faz: 'Libera a aba Cadastro, em que você cria perguntas novas para o perfil das pessoas.'
				}
			]
		},
		{
			id: 'admin.jornada',
			se: ['settings.manage', 'rbac.manage', 'audit.view'],
			nome: 'Aba Jornada',
			resumo: 'Os estágios por que uma pessoa passa, de visitante a membro.',
			rota: '/admin',
			aba: { tipo: 'aba', valor: 'jornada' },
			botoes: [
				{
					id: 'jornada.editar',
					nome: 'Editar',
					faz: 'Muda o nome, a descrição e a cor do estágio. Quem está nele continua onde está.'
				},
				{
					id: 'jornada.arquivar',
					nome: 'Arquivar',
					rotulos: ['Arquivar', 'Reativar'],
					faz: 'Tira o estágio das escolhas, sem mexer no histórico. "Reativar" devolve.',
					quando: 'Aparece nos estágios que a liderança criou.'
				},
				{
					id: 'jornada.criar',
					nome: 'Criar estágio',
					faz: 'Acrescenta um degrau à caminhada. Você diz a cor e se ele dá acesso de visitante ou de membro.'
				}
			]
		},
		{
			id: 'admin.cadastro',
			se: ['settings.manage', 'rbac.manage', 'audit.view'],
			nome: 'Aba Cadastro',
			resumo: 'O que o perfil de cada pessoa pergunta, além do que o app já traz.',
			rota: '/admin',
			aba: { tipo: 'aba', valor: 'cadastro' },
			botoes: [
				{
					id: 'campos.ligar',
					nome: 'Ir para Funcionalidades',
					faz: 'Leva à chave que libera esta aba.',
					quando: 'Aparece enquanto os campos personalizados estão desligados.'
				},
				{
					id: 'campos.obrigatorios',
					nome: 'Salvar obrigatórios',
					faz: 'Marque os campos que ninguém pode deixar em branco no perfil e salve.',
					quando: 'Aparece com os campos personalizados ligados.'
				},
				{
					id: 'campos.mexer',
					nome: 'Tornar obrigatório e Arquivar',
					rotulos: ['Tornar obrigatório', 'Tornar opcional', 'Arquivar', 'Reativar'],
					dentro: '[aria-label="Campos do cadastro"]',
					faz: 'Mudam uma pergunta que a equipe criou. "Arquivar" tira a pergunta do perfil e guarda o que já foi respondido.',
					quando: 'Aparece em cada pergunta que a equipe criou.'
				},
				{
					id: 'campos.criar',
					nome: 'Criar campo',
					faz: 'Faz uma pergunta nova no perfil: texto, número, data, sim ou não, ou uma lista de opções.',
					quando: 'Aparece com os campos personalizados ligados.'
				}
			]
		},
		{
			id: 'admin.papeis',
			se: ['settings.manage', 'rbac.manage', 'audit.view'],
			nome: 'Aba Papéis e permissões',
			resumo: 'O que cada papel pode fazer e quem tem cada um.',
			rota: '/admin',
			aba: { tipo: 'aba', valor: 'rbac' },
			botoes: [
				{
					id: 'papeis.permissoes',
					nome: 'Permissões',
					faz: 'Abre a lista do que o papel pode fazer. Marque ou desmarque e salve: vale na hora para quem o tem.',
					quando: 'Aparece nos papéis que você pode mudar.'
				},
				{
					id: 'papeis.lideranca',
					nome: 'Ver liderança',
					faz: 'O papel de líder tem regra própria, com mandato. Este botão leva até lá.'
				},
				{
					id: 'papeis.excluir',
					nome: 'Excluir',
					faz: 'Apaga um papel criado pela liderança. Quem o tinha perde na hora o que ele dava.',
					quando: 'Aparece nos papéis criados pela liderança.'
				},
				{
					id: 'papeis.revogar',
					nome: 'Revogar',
					faz: 'Tira o papel de uma pessoa. Ela perde na hora o que ele permitia.',
					quando: 'Aparece em cada papel que alguém tem.'
				},
				{
					id: 'papeis.atribuir',
					nome: 'Atribuir papel',
					faz: 'Dá um papel a alguém. "Escopo" diz onde vale: na equipe toda, em um subgrupo ou só para a própria pessoa.'
				},
				{
					id: 'papeis.criar',
					nome: 'Criar papel',
					faz: 'Cria um papel sob medida, como "tesoureiro". Depois, abra "Permissões" e escolha o que ele pode.'
				}
			]
		},
		{
			id: 'admin.auditoria',
			se: ['settings.manage', 'rbac.manage', 'audit.view'],
			nome: 'Aba Auditoria',
			resumo: 'O registro do que mudou no app: o que foi, quem fez e a que horas. Ninguém apaga.',
			rota: '/admin',
			aba: { tipo: 'aba', valor: 'auditoria' },
			botoes: [
				{
					id: 'auditoria.filtrar',
					nome: 'Filtrar por entidade',
					faz: 'Mostra só um assunto, como contas, financeiro, eventos ou papéis.'
				}
			]
		}
	]
};
