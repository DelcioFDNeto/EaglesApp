import type { HandleClientError } from '@sveltejs/kit';

/** O código ou o estilo da tela não chegou: cada navegador diz isso de um jeito. */
const NAO_BAIXOU =
	/dynamically imported module|importing a module script failed|unable to preload css/i;

/**
 * O que a página de erro diz. Sem isto, o SvelteKit escreve "Not Found" e "Internal Error". O
 * detalhe fica no console.
 */
export const handleError: HandleClientError = ({ error, status }) => {
	if (status === 404) return { message: 'Este endereço não existe no app.' };
	console.error(error);
	return {
		message: NAO_BAIXOU.test(String(error))
			? 'Esta tela não baixou. Confira a internet e tente de novo.'
			: 'Não foi possível abrir esta tela.'
	};
};
