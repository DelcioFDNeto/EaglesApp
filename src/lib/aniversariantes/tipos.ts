/** Quem faz aniversário, como `GET /api/calendario/aniversariantes` manda. */
export type Aniversariante = {
	id: string;
	nome: string;
	apelido: string | null;
	/** Quantos anos completa. Só para quem pode ver, como a foto de menor e o contato. */
	idade: number | null;
	dia: number;
	mes: number;
	fotoUrl: string | null;
	grupo: string | null;
	podeAbrirPerfil: boolean;
	contato: { phone: string | null } | null;
};

export type Mes = { ano: number; mes: number };
export type Dia = Mes & { dia: number };
