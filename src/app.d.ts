import type { Actor } from '$server/policy/policy';
import type { SessionRecord } from '$server/auth/session';
import type { MudancaDoEncontro } from '$shared/recados-do-encontro';
import type { Caminho } from '$lib/cadastro/passos';

declare global {
	/** `true` só no build da API (vite.config.ts): o servidor responde apenas /api/*. */
	const __EAGLES_SOMENTE_API__: boolean;

	namespace App {
		interface Locals {
			/** Quem está agindo nesta requisição. `null` quando não autenticado. */
			actor: Actor | null;
			/** Sessão ativa, para revogação e reautenticação. */
			session: SessionRecord | null;
			/** Nome da pessoa autenticada, para o cabeçalho. */
			displayName: string | null;
			/** Identificador da requisição, ecoado em logs e erros. */
			requestId: string;
		}

		interface PageData {
			usuario?: {
				personId: string;
				nome: string;
			} | null;
		}

		/** O que uma tela entrega à próxima, sem passar pelo endereço. */
		interface PageState {
			/** Da edição para a página do encontro: a mudança que o grupo ainda precisa saber. */
			mudanca?: MudancaDoEncontro;
			/** Cadastro pelo link: as etapas abertas até aqui. O "voltar" do celular volta uma. */
			ficha?: Caminho;
		}

		interface Error {
			code?: string;
			requestId?: string;
		}
	}
}

export {};
