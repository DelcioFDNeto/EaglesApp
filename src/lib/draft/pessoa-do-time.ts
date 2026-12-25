import { ATRIBUTOS_VAZIOS } from '$shared/atributos';
import type { PessoaDraft } from './tipos';

type Cara = Pick<PessoaDraft, 'nome' | 'apelido' | 'fotoUrl' | 'atributos'>;

/** Quem está num Draft guardado. Quem já saiu da equipe fica com o nome da época, sem foto. */
export function pessoaDoTime(
	pessoas: Map<string, PessoaDraft>,
	membro: { personId: string; nome: string }
): Cara {
	return (
		pessoas.get(membro.personId) ?? {
			nome: membro.nome,
			apelido: null,
			fotoUrl: null,
			atributos: ATRIBUTOS_VAZIOS
		}
	);
}
