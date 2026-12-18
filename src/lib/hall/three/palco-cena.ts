/**
 * Motor WebGL 3D cinematográfico do Palco do Eagles Awards (1280×720):
 *  - Nebulosa atmosférica volumétrica em GLSL reagindo a cores, névoa, bloom e energia de áudio;
 *  - Piso de teatro em perspectiva 3D real com poça de luz refletiva e friso dourado;
 *  - Até 6 feixes volumétricos 3D (moving-head god-rays) coreografados por etapa da cerimônia
 *    (abertura, troféus, categoria, indicados, caçada de holofotes no suspense, explosão no vencedor);
 *  - Astrolábio / Anéis Dourados Giroscópicos 3D PBR atrás da categoria e do vencedor;
 *  - Onda de choque volumétrica 3D em shader + Confete metálico 3D instanciado (`InstancedMesh`)
 *    com rotação física real nos 3 eixos, gravidade, arrasto e reflexo especular;
 *  - Campo GPU de partículas 3D (estrelas, brasas, bokeh, penas/ouro, cristais).
 */
import type * as ThreeNS from 'three';
import {
	ASSETS_TEMA_STAR_WARS,
	detectarCapacidadeNavegador,
	misturarHex,
	resolverPerfilGrafico,
	type ConfigVisualHall
} from '$shared/hall/visual';
import {
	carregarThree,
	criarAmbienteEstudio,
	criarCampoHiperespaco,
	criarMaterialFeixeVolumetrico,
	criarMaterialNebulosaFundo,
	criarMaterialOndaChoque,
	criarMaterialParticulasGPU,
	criarMaterialSabreLuz,
	criarMonitorFps,
	criarRendererSeguro,
	indiceEstiloParticulas,
	suportaWebGL,
	type MaterialFeixe
} from './ambiente';
import type { TipoExplosaoPalco } from '../cerimonia/particulas';
import type { Etapa } from '../cerimonia/sequencia';

export type EstadoPalco3D = {
	aberta: boolean;
	etapa: Etapa['tipo'];
	config: ConfigVisualHall;
	calmo: boolean;
};

export type ControladorPalco3D = {
	atualizar: (novo: EstadoPalco3D) => void;
	dispararExplosao: (tipo: TipoExplosaoPalco) => void;
	destruir: () => void;
};

type Confete3D = {
	ativo: boolean;
	x: number;
	y: number;
	z: number;
	vx: number;
	vy: number;
	vz: number;
	rx: number;
	ry: number;
	rz: number;
	vrx: number;
	vry: number;
	vrz: number;
	escalaX: number;
	escalaY: number;
	vida: number;
	vidaMax: number;
	corIdx: number;
};

export async function montarCenaPalco3D(
	canvas: HTMLCanvasElement,
	inicial: EstadoPalco3D,
	obterNivelAudio?: () => number
): Promise<ControladorPalco3D | null> {
	if (!suportaWebGL()) return null;
	const THREE = await carregarThree();
	const perfil = resolverPerfilGrafico(
		inicial.config.efeitos3d.qualidade,
		detectarCapacidadeNavegador()
	);
	const rendererSeguro = criarRendererSeguro(THREE, canvas, {
		antialias: perfil.antialias,
		dprMax: perfil.dprMax,
		alpha: true
	});
	if (!rendererSeguro) return null;
	const renderer: ThreeNS.WebGLRenderer = rendererSeguro;

	renderer.setSize(1280, 720, false);

	const cena = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 60);
	camera.position.set(0, 0.35, 9.6);
	camera.lookAt(0, 0.05, 0);

	let envTex = criarAmbienteEstudio(
		THREE,
		renderer,
		inicial.config.luzes.corLuz,
		inicial.config.luzes.corRecorte,
		inicial.config.cores.fundoPrimario
	);
	cena.environment = envTex;

	// ---- 1. Fundo volumétrico atmosférico ----
	const fundoGeo = new THREE.PlaneGeometry(24, 14);
	const fundoMat = criarMaterialNebulosaFundo(
		THREE,
		inicial.config.cores.fundoPrimario,
		inicial.config.cores.fundoSecundario,
		inicial.config.luzes.corLuz,
		inicial.config.cores.acento
	);
	const fundoMesh = new THREE.Mesh(fundoGeo, fundoMat);
	fundoMesh.position.set(0, 0.2, -5.2);
	cena.add(fundoMesh);

	// ---- 2. Piso de teatro 3D em perspectiva com degradê suave no horizonte ----
	const pisoMat = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: {
			uBase: {
				value: new THREE.Color(misturarHex(inicial.config.cores.fundoPrimario, '#090305', 0.65))
			},
			uLight: { value: new THREE.Color(inicial.config.luzes.corLuz) },
			uGlow: { value: 0.28 * inicial.config.luzes.holofotes }
		},
		vertexShader: /* glsl */ `
			varying vec2 vUv;
			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			uniform vec3 uBase;
			uniform vec3 uLight;
			uniform float uGlow;
			varying vec2 vUv;
			void main() {
				// vUv.y = 1 na borda do fundo (horizonte), 0 na frente do palco
				float horizonte = smoothstep(1.0, 0.56, vUv.y);
				float lateral = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
				vec2 centro = (vUv - vec2(0.5, 0.54)) * vec2(1.45, 2.2);
				float reflexo = pow(max(0.0, 1.0 - length(centro)), 2.2);
				vec3 col = mix(uBase * 0.55, uBase * 1.15, 1.0 - vUv.y);
				col += uLight * reflexo * uGlow;
				gl_FragColor = vec4(col, horizonte * lateral * 0.92);
			}
		`
	}) as ThreeNS.ShaderMaterial & {
		uniforms: {
			uBase: { value: ThreeNS.Color };
			uLight: { value: ThreeNS.Color };
			uGlow: { value: number };
		};
	};
	const pisoGeo = new THREE.PlaneGeometry(20, 8.6);
	const pisoMesh = new THREE.Mesh(pisoGeo, pisoMat);
	pisoMesh.rotation.x = -Math.PI / 2;
	pisoMesh.position.set(0, -2.68, 0.35);
	cena.add(pisoMesh);

	// Poça luminosa refletiva no piso sob o centro do palco
	const pocaGeo = new THREE.CircleGeometry(3.4, 48);
	const pocaMat = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		uniforms: {
			uColor: { value: new THREE.Color(inicial.config.luzes.corLuz) },
			uOpacity: { value: 0.45 }
		},
		vertexShader: /* glsl */ `
			varying vec2 vUv;
			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			uniform vec3 uColor;
			uniform float uOpacity;
			varying vec2 vUv;
			void main() {
				float r = length(vUv - 0.5) * 2.0;
				float glow = pow(max(0.0, 1.0 - r), 2.1);
				gl_FragColor = vec4(uColor, glow * uOpacity);
			}
		`
	}) as ThreeNS.ShaderMaterial & {
		uniforms: { uColor: { value: ThreeNS.Color }; uOpacity: { value: number } };
	};
	const pocaMesh = new THREE.Mesh(pocaGeo, pocaMat);
	pocaMesh.rotation.x = -Math.PI / 2;
	pocaMesh.position.set(0, -2.53, -0.4);
	cena.add(pocaMesh);

	// Projeção holográfica 3D do Símbolo oficial da Resistência dos Eagles no piso do palco (Star Wars)
	const emblemaPisoGeo = new THREE.PlaneGeometry(3.2, 3.2);
	let texturaResistencia: ThreeNS.Texture | null = null;
	const emblemaPisoMat = new THREE.MeshBasicMaterial({
		color: '#ffffff',
		transparent: true,
		opacity: 0,
		blending: THREE.AdditiveBlending,
		depthWrite: false
	});
	const emblemaPisoMesh = new THREE.Mesh(emblemaPisoGeo, emblemaPisoMat);
	emblemaPisoMesh.rotation.x = -Math.PI / 2;
	emblemaPisoMesh.position.set(0, -2.5, -0.2);
	emblemaPisoMesh.visible = false;
	cena.add(emblemaPisoMesh);

	let carregandoTexturaResistencia = false;
	function garantirTexturaResistencia() {
		if (texturaResistencia || carregandoTexturaResistencia || destruido) return;
		carregandoTexturaResistencia = true;
		const loader = new THREE.TextureLoader();
		loader.load(
			ASSETS_TEMA_STAR_WARS.simboloResistencia,
			(tex) => {
				if (destruido) {
					tex.dispose();
					return;
				}
				tex.colorSpace = THREE.SRGBColorSpace;
				texturaResistencia = tex;
				emblemaPisoMat.map = tex;
				emblemaPisoMat.needsUpdate = true;
			},
			undefined,
			() => {
				carregandoTexturaResistencia = false;
			}
		);
	}

	// ---- 3. Iluminação física 3D ----
	const luzAmb = new THREE.AmbientLight(
		inicial.config.luzes.corLuz,
		inicial.config.luzes.ambiente * 0.7
	);
	cena.add(luzAmb);

	const luzPalco = new THREE.PointLight(
		inicial.config.luzes.corLuz,
		inicial.config.luzes.holofotes * 14,
		22,
		1.5
	);
	luzPalco.position.set(0, 4.2, 2.2);
	cena.add(luzPalco);

	const luzRecorteE = new THREE.PointLight(
		inicial.config.luzes.corRecorte,
		inicial.config.luzes.holofotes * 9,
		18,
		1.6
	);
	luzRecorteE.position.set(-5.2, 2.2, -1.8);
	cena.add(luzRecorteE);

	const luzRecorteD = new THREE.PointLight(
		inicial.config.cores.acento,
		inicial.config.luzes.holofotes * 9,
		18,
		1.6
	);
	luzRecorteD.position.set(5.2, 2.2, -1.8);
	cena.add(luzRecorteD);

	// ---- 4. Astrolábio / Anéis Giroscópicos 3D PBR atrás da Categoria & Vencedor ----
	const astrolabio = new THREE.Group();
	astrolabio.position.set(0, 0.25, -2.1);
	const matOuroPbr = new THREE.MeshPhysicalMaterial({
		color: new THREE.Color(inicial.config.cores.destaque),
		metalness: inicial.config.cores.metalicidade,
		roughness: inicial.config.cores.rugosidade,
		clearcoat: 0.5,
		envMapIntensity: 1.5,
		emissive: new THREE.Color(inicial.config.cores.destaque),
		emissiveIntensity: 0.16 * inicial.config.luzes.bloom,
		transparent: true,
		opacity: 0
	});
	const matBrilhoPbr = new THREE.MeshPhysicalMaterial({
		color: new THREE.Color(inicial.config.cores.brilho),
		metalness: 0.96,
		roughness: 0.12,
		envMapIntensity: 1.7,
		emissive: new THREE.Color(inicial.config.cores.brilho),
		emissiveIntensity: 0.25 * inicial.config.luzes.bloom,
		transparent: true,
		opacity: 0
	});

	const anelExt = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.032, 14, 72), matOuroPbr);
	const anelMed = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.022, 12, 64), matBrilhoPbr);
	const anelInt = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.018, 10, 56), matOuroPbr);
	// Núcleo geométrico Holocron Jedi (exibido no cenário Star Wars)
	const holocronGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.15, 0));
	const holocronMat = new THREE.LineBasicMaterial({
		color: new THREE.Color(inicial.config.cores.acento),
		transparent: true,
		opacity: 0,
		blending: THREE.AdditiveBlending,
		depthWrite: false
	});
	const holocronCore = new THREE.LineSegments(holocronGeo, holocronMat);
	astrolabio.add(anelExt, anelMed, anelInt, holocronCore);
	cena.add(astrolabio);

	// ---- 4b. Campo estelar 3D de Hiperespaço + Sabres de Luz Cruzados (cenário Star Wars) ----
	const hiperespaco = criarCampoHiperespaco(
		THREE,
		Math.round(140 * perfil.particulasMult),
		inicial.config.cores.acento,
		inicial.config.cores.destaque,
		8.2
	);
	cena.add(hiperespaco.malha);

	const sabreGrupo = new THREE.Group();
	sabreGrupo.position.set(0, -0.25, -2.55);
	const laminaGeo = new THREE.PlaneGeometry(0.42, 6.4);
	laminaGeo.translate(0, 3.2, 0);
	const sabreMatE = criarMaterialSabreLuz(THREE, inicial.config.luzes.corLuz);
	const sabreMatD = criarMaterialSabreLuz(THREE, inicial.config.luzes.corRecorte);
	const sabreE = new THREE.Mesh(laminaGeo, sabreMatE);
	sabreE.position.set(-2.35, -2.2, 0);
	sabreE.rotation.z = -0.58;
	const sabreD = new THREE.Mesh(laminaGeo, sabreMatD);
	sabreD.position.set(2.35, -2.2, 0.04);
	sabreD.rotation.z = 0.58;
	sabreGrupo.add(sabreE, sabreD);
	cena.add(sabreGrupo);
	let warpAtual = 0.25;
	let picoWarp = 0;
	let opacidadeSabres = 0;

	// ---- 5. Até 6 Feixes Volumétricos 3D (Moving-Head Searchlights) ----
	const MAX_FEIXES = 6;
	const posFeixesX = [-5.4, 5.4, -2.7, 2.7, -4.1, 4.1];
	const feixeGeo = new THREE.ConeGeometry(1.65, 9.6, 24, 1, true);
	// Move pivô para o topo do cone (o ponto do projetor no teto!)
	feixeGeo.translate(0, -4.8, 0);

	const feixes: {
		pivo: ThreeNS.Group;
		mat: MaterialFeixe;
		baseX: number;
		fase: number;
	}[] = [];

	for (let i = 0; i < MAX_FEIXES; i++) {
		const pivo = new THREE.Group();
		pivo.position.set(posFeixesX[i]!, 4.4, i < 2 ? -1.4 : -2.6);
		const cor = i % 2 === 0 ? inicial.config.luzes.corLuz : inicial.config.luzes.corRecorte;
		const mat = criarMaterialFeixeVolumetrico(THREE, cor, 0.22);
		const mesh = new THREE.Mesh(feixeGeo, mat);
		pivo.add(mesh);
		cena.add(pivo);
		feixes.push({ pivo, mat, baseX: posFeixesX[i]!, fase: i * 1.15 });
	}

	// ---- 6. Onda de choque 3D em shader (revelação / reações) ----
	const ondaGeo = new THREE.PlaneGeometry(11.5, 11.5);
	const ondaMat = criarMaterialOndaChoque(THREE, inicial.config.cores.brilho);
	const ondaMesh = new THREE.Mesh(ondaGeo, ondaMat);
	ondaMesh.position.set(0, 0.15, -1.2);
	cena.add(ondaMesh);
	let progressoOnda = 1.0;

	// ---- 7. Campo GPU de poeira / estrelas / brasas / bokeh 3D ----
	const MAX_AMBIENTE = Math.round(140 * perfil.particulasMult);
	const ambPos = new Float32Array(MAX_AMBIENTE * 3);
	const ambTam = new Float32Array(MAX_AMBIENTE);
	const ambFas = new Float32Array(MAX_AMBIENTE);
	const ambMix = new Float32Array(MAX_AMBIENTE);
	const ambVelY = new Float32Array(MAX_AMBIENTE);

	for (let i = 0; i < MAX_AMBIENTE; i++) {
		ambPos[i * 3] = (((i * 79) % 100) / 50 - 1) * 7.2;
		ambPos[i * 3 + 1] = -2.4 + ((i * 47) % 100) / 15.5;
		ambPos[i * 3 + 2] = -3.8 + ((i * 31) % 100) / 19;
		ambTam[i] = 0.08 + (i % 6) * 0.042;
		ambFas[i] = (i * 0.618) % 1;
		ambMix[i] = (i % 10) / 10;
		ambVelY[i] = 0.18 + (i % 7) * 0.06;
	}
	const ambGeo = new THREE.BufferGeometry();
	ambGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3));
	ambGeo.setAttribute('aSize', new THREE.BufferAttribute(ambTam, 1));
	ambGeo.setAttribute('aPhase', new THREE.BufferAttribute(ambFas, 1));
	ambGeo.setAttribute('aMix', new THREE.BufferAttribute(ambMix, 1));
	const ambMat = criarMaterialParticulasGPU(
		THREE,
		inicial.config.cores.destaque,
		inicial.config.cores.brilho,
		inicial.config.cores.acento
	);
	ambMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
	const pontosAmbiente = new THREE.Points(ambGeo, ambMat);
	cena.add(pontosAmbiente);

	// ---- 8. Confete 3D metálico instanciado (InstancedMesh com giro real em X/Y/Z) ----
	const MAX_CONFETES = Math.round(180 * perfil.particulasMult);
	const confeteGeo = new THREE.PlaneGeometry(0.16, 0.24);
	const confeteMat = new THREE.MeshStandardMaterial({
		color: '#ffffff',
		metalness: 0.82,
		roughness: 0.22,
		side: THREE.DoubleSide,
		envMapIntensity: 1.8
	});
	const confeteMesh = new THREE.InstancedMesh(confeteGeo, confeteMat, MAX_CONFETES);
	confeteMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
	confeteMesh.frustumCulled = false;
	cena.add(confeteMesh);

	const confetes: Confete3D[] = Array.from({ length: MAX_CONFETES }, () => ({
		ativo: false,
		x: 0,
		y: -20,
		z: 0,
		vx: 0,
		vy: 0,
		vz: 0,
		rx: 0,
		ry: 0,
		rz: 0,
		vrx: 0,
		vry: 0,
		vrz: 0,
		escalaX: 1,
		escalaY: 1,
		vida: 0,
		vidaMax: 1,
		corIdx: 0
	}));
	const dummy = new THREE.Object3D();
	const corTmp = new THREE.Color();
	let cursorConfete = 0;

	// Esconde instâncias inicialmente fora da câmera
	dummy.position.set(0, -30, 0);
	dummy.scale.set(0, 0, 0);
	dummy.updateMatrix();
	for (let i = 0; i < MAX_CONFETES; i++) {
		confeteMesh.setMatrixAt(i, dummy.matrix);
		confeteMesh.setColorAt(i, corTmp.set('#f2c14e'));
	}
	confeteMesh.instanceMatrix.needsUpdate = true;
	if (confeteMesh.instanceColor) confeteMesh.instanceColor.needsUpdate = true;

	let estado = inicial;
	let assinaturaEnv = `${inicial.config.luzes.corLuz}|${inicial.config.luzes.corRecorte}|${inicial.config.cores.fundoPrimario}`;
	let astrolabioOpacidade = 0;
	let focusFundo = 0.5;
	let audioSuave = 0;
	let tempo = 0;
	let ultimo = 0;
	let raf = 0;
	let destruido = false;
	let dprFator = 1;

	const monitorFps = criarMonitorFps((fator) => {
		dprFator = fator;
		const p = resolverPerfilGrafico(
			estado.config.efeitos3d.qualidade,
			detectarCapacidadeNavegador()
		);
		const dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, p.dprMax) * dprFator);
		renderer.setPixelRatio(dpr);
		ambMat.uniforms.uPixelRatio.value = dpr;
	});

	function paletaDaExplosao(tipo: TipoExplosaoPalco): string[] {
		const { cores, luzes } = estado.config;
		if (tipo === 'drama') return [cores.destaque, cores.cortina, luzes.corRecorte, cores.brilho];
		if (tipo === 'comedia') return [cores.brilho, cores.destaque, cores.acento, '#ffcf56'];
		if (tipo === 'ouro' || tipo === 'categoria')
			return [cores.brilho, cores.destaque, luzes.corLuz];
		return [cores.brilho, cores.destaque, cores.acento, luzes.corLuz, '#ffffff'];
	}

	function dispararExplosao(tipo: TipoExplosaoPalco) {
		if (destruido || estado.calmo) return;
		const cfg = estado.config;
		const mult = Math.max(0, Math.min(2, cfg.particulas.explosao));
		if (
			cfg.particulas.ondaChoque &&
			(tipo === 'vencedor' || tipo === 'festa' || tipo === 'categoria')
		) {
			progressoOnda = 0;
			ondaMat.uniforms.uColor.value.set(tipo === 'festa' ? cfg.cores.acento : cfg.cores.brilho);
			ondaMat.uniforms.uIntensity.value = Math.min(
				1.4,
				0.85 * cfg.luzes.bloom * Math.max(0.5, mult)
			);
		}
		if (cfg.efeitos3d.cenarioTema === 'star-wars' || cfg.particulas.estilo === 'hiperespaco') {
			picoWarp = tipo === 'vencedor' ? 1.75 : 1.05;
		}
		if (mult <= 0.05 || MAX_CONFETES === 0) return;

		const paleta = paletaDaExplosao(tipo);
		const quantidade = Math.min(
			MAX_CONFETES,
			Math.round(
				(tipo === 'vencedor' ? 110 : tipo === 'festa' ? 85 : 46) * mult * perfil.particulasMult
			)
		);

		for (let i = 0; i < quantidade; i++) {
			const c = confetes[cursorConfete]!;
			cursorConfete = (cursorConfete + 1) % MAX_CONFETES;
			c.ativo = true;
			c.vida = 0;
			c.vidaMax = 2.4 + Math.random() * 2.1;

			// Canhões laterais ou explosão central
			const canhao = i % 3;
			if (tipo === 'vencedor' && canhao === 0) {
				c.x = (Math.random() - 0.5) * 1.1;
				c.y = 0.25 + (Math.random() - 0.5) * 0.7;
				c.z = -0.3 + (Math.random() - 0.5) * 1.2;
				const ang = Math.random() * Math.PI * 2;
				const spd = 2.2 + Math.random() * 4.8;
				c.vx = Math.cos(ang) * spd;
				c.vy = Math.sin(ang) * spd * 0.85 + 2.4;
				c.vz = (Math.random() - 0.5) * 3.8;
			} else if (canhao === 1) {
				c.x = -4.8;
				c.y = -2.3;
				c.z = -0.5 + (Math.random() - 0.5) * 1.4;
				c.vx = 2.4 + Math.random() * 3.2;
				c.vy = 5.4 + Math.random() * 3.2;
				c.vz = (Math.random() - 0.5) * 2.4;
			} else {
				c.x = 4.8;
				c.y = -2.3;
				c.z = -0.5 + (Math.random() - 0.5) * 1.4;
				c.vx = -(2.4 + Math.random() * 3.2);
				c.vy = 5.4 + Math.random() * 3.2;
				c.vz = (Math.random() - 0.5) * 2.4;
			}

			c.rx = Math.random() * Math.PI * 2;
			c.ry = Math.random() * Math.PI * 2;
			c.rz = Math.random() * Math.PI * 2;
			c.vrx = (Math.random() - 0.5) * 11;
			c.vry = (Math.random() - 0.5) * 11;
			c.vrz = (Math.random() - 0.5) * 9;
			c.escalaX = 0.7 + Math.random() * 0.8;
			c.escalaY = 0.7 + Math.random() * 0.9;
			c.corIdx = i % paleta.length;

			corTmp.set(paleta[c.corIdx]!);
			confeteMesh.setColorAt(cursorConfete === 0 ? MAX_CONFETES - 1 : cursorConfete - 1, corTmp);
		}
		if (confeteMesh.instanceColor) confeteMesh.instanceColor.needsUpdate = true;
	}

	function sincronizarCoresELuzes() {
		const cfg = estado.config;
		fundoMat.uniforms.uBg1.value.set(cfg.cores.fundoPrimario);
		fundoMat.uniforms.uBg2.value.set(cfg.cores.fundoSecundario);
		fundoMat.uniforms.uLight.value.set(cfg.luzes.corLuz);
		fundoMat.uniforms.uAccent.value.set(cfg.cores.acento);
		fundoMat.uniforms.uFog.value = cfg.luzes.nevoaVolumetrica;
		fundoMat.uniforms.uBloom.value = cfg.luzes.bloom;
		const ehStarWars = cfg.efeitos3d.cenarioTema === 'star-wars';
		fundoMat.uniforms.uAlpha.value = ehStarWars && cfg.efeitos3d.usarAssetsTematicos ? 0.34 : 1.0;
		if (ehStarWars && cfg.efeitos3d.usarAssetsTematicos) garantirTexturaResistencia();

		holocronMat.color.set(cfg.cores.acento);
		sabreMatE.uniforms.uColor.value.set(cfg.luzes.corLuz);
		sabreMatD.uniforms.uColor.value.set(cfg.luzes.corRecorte);

		pisoMat.uniforms.uBase.value.set(misturarHex(cfg.cores.fundoPrimario, '#090305', 0.65));
		pisoMat.uniforms.uLight.value.set(cfg.luzes.corLuz);
		pisoMat.uniforms.uGlow.value = 0.28 * cfg.luzes.holofotes;
		pocaMat.uniforms.uColor.value.set(cfg.luzes.corLuz);

		luzAmb.color.set(cfg.luzes.corLuz);
		luzAmb.intensity = cfg.luzes.ambiente * 0.72;
		luzPalco.color.set(cfg.luzes.corLuz);
		luzRecorteE.color.set(cfg.luzes.corRecorte);
		luzRecorteD.color.set(cfg.cores.acento);

		matOuroPbr.color.set(cfg.cores.destaque);
		matOuroPbr.metalness = cfg.cores.metalicidade;
		matOuroPbr.roughness = cfg.cores.rugosidade;
		matOuroPbr.emissive.set(cfg.cores.destaque);
		matOuroPbr.emissiveIntensity = 0.16 * cfg.luzes.bloom;
		matBrilhoPbr.color.set(cfg.cores.brilho);
		matBrilhoPbr.emissive.set(cfg.cores.brilho);
		matBrilhoPbr.emissiveIntensity = 0.25 * cfg.luzes.bloom;

		ambMat.uniforms.uColorA.value.set(cfg.cores.destaque);
		ambMat.uniforms.uColorB.value.set(cfg.cores.brilho);
		ambMat.uniforms.uColorC.value.set(cfg.cores.acento);
		ambMat.uniforms.uStyle.value = indiceEstiloParticulas(cfg.particulas.estilo);
		ambMat.uniforms.uOpacity.value = Math.min(1, 0.48 + cfg.particulas.densidade * 0.35);

		feixes.forEach((f, i) => {
			f.mat.uniforms.uColor.value.set(i % 2 === 0 ? cfg.luzes.corLuz : cfg.luzes.corRecorte);
		});

		const novaAssEnv = `${cfg.luzes.corLuz}|${cfg.luzes.corRecorte}|${cfg.cores.fundoPrimario}`;
		if (novaAssEnv !== assinaturaEnv) {
			assinaturaEnv = novaAssEnv;
			const novo = criarAmbienteEstudio(
				THREE,
				renderer,
				cfg.luzes.corLuz,
				cfg.luzes.corRecorte,
				cfg.cores.fundoPrimario
			);
			cena.environment = novo;
			envTex.dispose();
			envTex = novo;
		}
	}

	function quadro(agora: number) {
		raf = 0;
		if (destruido || document.hidden) return;
		const dt = ultimo ? Math.min(0.05, Math.max(0.004, (agora - ultimo) / 1000)) : 0.016;
		ultimo = agora;
		monitorFps.registrar(dt);

		const cfg = estado.config;
		const ritmo = cfg.tempos.velocidadeGeral;
		tempo += dt * ritmo;

		// Leitura suave da energia de áudio (0..1)
		const nivelBruto = cfg.efeitos3d.audioReativo && obterNivelAudio ? obterNivelAudio() : 0;
		audioSuave += (nivelBruto - audioSuave) * Math.min(1, dt * 10);

		const ehSuspense = estado.etapa === 'suspense';
		const ehVencedor = estado.etapa === 'vencedor';
		const ehCategoria = estado.etapa === 'categoria';
		const ehTrofeu = estado.etapa === 'trofeu';
		const ehIntro = estado.etapa === 'introducao';
		const ehCategoriasLista = estado.etapa === 'categorias';

		// Alvos cinematográficos por etapa
		const alvoFocus = ehSuspense
			? 0.14
			: ehIntro
				? 0.22
				: ehVencedor
					? 1.0
					: ehCategoria || ehCategoriasLista || ehTrofeu
						? 0.8
						: 0.55;
		focusFundo += (alvoFocus - focusFundo) * Math.min(1, dt * 3.2);

		const ehStarWars = cfg.efeitos3d.cenarioTema === 'star-wars';
		const alvoAstrolabio = ehCategoria ? 0.85 : ehVencedor ? 0.95 : ehTrofeu ? 0.52 : 0;
		astrolabioOpacidade += (alvoAstrolabio - astrolabioOpacidade) * Math.min(1, dt * 3.0);
		matOuroPbr.opacity = astrolabioOpacidade;
		matBrilhoPbr.opacity = astrolabioOpacidade * 0.9;
		holocronMat.opacity = ehStarWars
			? astrolabioOpacidade * Math.min(1, cfg.efeitos3d.holograma * 0.85)
			: 0;
		holocronCore.visible = holocronMat.opacity > 0.02;
		astrolabio.visible = astrolabioOpacidade > 0.02;

		if (astrolabio.visible) {
			const velAstro = (ehVencedor ? 1.25 : 0.72) * (1 + audioSuave * 0.65);
			anelExt.rotation.z = tempo * 0.28 * velAstro;
			anelExt.rotation.x = 0.42 + Math.sin(tempo * 0.5) * 0.18;
			anelMed.rotation.y = tempo * 0.46 * velAstro;
			anelMed.rotation.x = -0.55;
			anelInt.rotation.z = -tempo * 0.62 * velAstro;
			anelInt.rotation.y = Math.cos(tempo * 0.4) * 0.35;
			if (holocronCore.visible) {
				holocronCore.rotation.y = -tempo * 0.85 * velAstro;
				holocronCore.rotation.x = tempo * 0.42 * velAstro;
			}
			const escAstro = (ehVencedor ? 1.22 : 0.92) + audioSuave * 0.12;
			astrolabio.scale.setScalar(escAstro);
		}

		// Campo 3D de salto no Hiperespaço + Sabres de Luz Cruzados (Star Wars)
		const hiperAtivo =
			(ehStarWars || cfg.particulas.estilo === 'hiperespaco') && cfg.efeitos3d.hiperespaco > 0.02;
		picoWarp = Math.max(0, picoWarp - dt * 1.15);
		const warpAlvo = ehSuspense
			? 1.45
			: ehIntro
				? 0.16
				: ehVencedor
					? 0.95
					: ehCategoria || ehCategoriasLista || ehTrofeu
						? 0.48
						: 0.28;
		warpAtual += (warpAlvo + picoWarp - warpAtual) * Math.min(1, dt * 3.4);
		hiperespaco.atualizar(
			estado.calmo ? 0 : dt,
			warpAtual * cfg.efeitos3d.hiperespaco,
			cfg.luzes.velocidadeLuzes * ritmo,
			cfg.cores.acento,
			cfg.cores.destaque,
			hiperAtivo
				? Math.min(0.95, (estado.aberta ? 0.72 : 0.35) * Math.max(0.5, cfg.efeitos3d.hiperespaco))
				: 0
		);

		const alvoSabres =
			ehStarWars && cfg.efeitos3d.sabresCruzados && estado.aberta && !ehIntro && !ehCategoriasLista
				? ehVencedor
					? 0.95
					: ehCategoria
						? 0.68
						: ehSuspense
							? 0.5
							: ehTrofeu
								? 0.44
								: 0.22
				: 0;
		opacidadeSabres += (alvoSabres - opacidadeSabres) * Math.min(1, dt * 3.5);
		sabreGrupo.visible = opacidadeSabres > 0.02;
		if (sabreGrupo.visible) {
			const osc = Math.sin(tempo * (ehSuspense ? 3.2 : 1.1)) * (ehSuspense ? 0.12 : 0.045);
			const abertura = ehVencedor ? 0.62 : ehCategoria ? 0.54 : 0.72;
			sabreE.rotation.z = -(abertura + osc);
			sabreD.rotation.z = abertura + osc;
			const pulsoSabre = 1 + audioSuave * 0.8 + picoWarp * 0.35;
			sabreMatE.uniforms.uTime.value = tempo;
			sabreMatD.uniforms.uTime.value = tempo + 1.7;
			sabreMatE.uniforms.uOpacity.value = opacidadeSabres * Math.min(1.2, cfg.luzes.bloom);
			sabreMatD.uniforms.uOpacity.value = opacidadeSabres * Math.min(1.2, cfg.luzes.bloom);
			sabreMatE.uniforms.uPulse.value = pulsoSabre;
			sabreMatD.uniforms.uPulse.value = pulsoSabre;
		}

		// Câmera com respiração suave de cinema (escala com cameraDinamica)
		const camAmp = estado.calmo ? 0 : cfg.efeitos3d.cameraDinamica * cfg.efeitos3d.profundidade;
		camera.position.x = Math.sin(tempo * 0.28) * 0.24 * camAmp;
		camera.position.y = 0.35 + Math.cos(tempo * 0.22) * 0.1 * camAmp;
		camera.position.z = 9.6 - (ehVencedor ? 0.32 : ehSuspense ? 0.22 : 0) * Math.min(1, camAmp);
		camera.lookAt(0, 0.05, 0);

		// Fundo & piso
		fundoMat.uniforms.uTime.value = tempo * cfg.luzes.velocidadeLuzes;
		fundoMat.uniforms.uAudio.value = audioSuave;
		fundoMat.uniforms.uFocus.value = focusFundo;
		pocaMat.uniforms.uOpacity.value =
			(estado.aberta ? 0.42 : 0.12) * cfg.luzes.holofotes * (1 + audioSuave * 0.45);

		const mostrarEmblemaPiso =
			ehStarWars &&
			cfg.efeitos3d.usarAssetsTematicos &&
			estado.aberta &&
			texturaResistencia !== null;
		emblemaPisoMesh.visible = mostrarEmblemaPiso;
		if (mostrarEmblemaPiso) {
			const pulsoEmblema = 0.85 + 0.15 * Math.sin(tempo * 1.8) + audioSuave * 0.35;
			emblemaPisoMat.opacity =
				Math.min(
					0.42,
					(ehVencedor ? 0.34 : ehCategoria || ehTrofeu ? 0.28 : 0.18) *
						Math.max(0.4, cfg.efeitos3d.holograma)
				) * pulsoEmblema;
		}

		// Intensidade das luzes físicas + pulso de áudio
		const pulsoAudio = 1 + audioSuave * 0.55;
		luzPalco.intensity =
			cfg.luzes.holofotes * (ehIntro ? 5.5 : ehSuspense ? 6 : ehVencedor ? 20 : 14) * pulsoAudio;
		luzRecorteE.intensity =
			cfg.luzes.holofotes * (ehIntro ? 4.5 : ehVencedor ? 13 : 8.5) * pulsoAudio;
		luzRecorteD.intensity =
			cfg.luzes.holofotes * (ehIntro ? 4.5 : ehVencedor ? 13 : 8.5) * pulsoAudio;

		// Feixes volumétricos 3D (moving-head god-rays)
		const limiteFeixes = Math.min(
			cfg.luzes.feixesVolumetricos ? cfg.luzes.quantidadeFeixes : 0,
			perfil.feixesMax
		);
		const velLuz = cfg.luzes.velocidadeLuzes;

		for (let i = 0; i < MAX_FEIXES; i++) {
			const f = feixes[i]!;
			const ativo = i < limiteFeixes && (estado.aberta || i < 2);
			f.pivo.visible = ativo;
			if (!ativo) continue;

			const sinal = i % 2 === 0 ? 1 : -1;
			let rotZ: number;
			let opBase = 0.21 * cfg.luzes.holofotes;

			if (ehIntro) {
				// Clima espacial/cinema sereno: feixes suaves nas bordas para máxima leitura do letreiro
				rotZ = sinal * 0.52 + Math.sin(tempo * 0.35 * velLuz + f.fase) * 0.1;
				opBase *= 0.28;
			} else if (ehSuspense) {
				// Caçada dramática e acelerada de holofotes no suspense!
				rotZ = Math.sin(tempo * (2.6 + i * 0.55) * velLuz + f.fase) * 0.62 + sinal * 0.14;
				opBase *= 1.3;
			} else if (ehVencedor) {
				// Leque triunfal aberto ao redor do vencedor
				rotZ = sinal * (0.28 + (i % 3) * 0.14) + Math.sin(tempo * 1.1 * velLuz + f.fase) * 0.12;
				opBase *= 1.38;
			} else if (ehCategoria) {
				// Converge no centro iluminando a águia da categoria
				rotZ = sinal * 0.42 + Math.sin(tempo * 0.7 * velLuz + f.fase) * 0.08;
				opBase *= 1.18;
			} else if (ehTrofeu) {
				// Holofotes de galeria enquadrando o troféu 3D e a foto da conquista
				rotZ = sinal * 0.36 + Math.sin(tempo * 0.55 * velLuz + f.fase) * 0.12;
				opBase *= 1.18;
			} else {
				// Varredura suave de teatro
				rotZ = sinal * 0.34 + Math.sin(tempo * 0.45 * velLuz + f.fase) * 0.26;
			}

			f.pivo.rotation.z = rotZ;
			f.mat.uniforms.uTime.value = tempo * velLuz;
			f.mat.uniforms.uOpacity.value = Math.min(0.65, opBase);
			f.mat.uniforms.uPulse.value =
				0.92 + 0.08 * Math.sin(tempo * 2.1 + f.fase) + audioSuave * 0.35;
		}

		// Onda de choque 3D
		if (progressoOnda < 1.0) {
			progressoOnda = Math.min(1.0, progressoOnda + dt * 0.95 * ritmo);
			ondaMesh.visible = true;
			ondaMat.uniforms.uProgress.value = progressoOnda;
			const esc = 0.45 + progressoOnda * 1.15;
			ondaMesh.scale.setScalar(esc);
		} else {
			ondaMesh.visible = false;
		}

		// Partículas GPU contínuas no ar
		const qtdAmb = estado.calmo
			? 0
			: Math.min(
					MAX_AMBIENTE,
					Math.round(MAX_AMBIENTE * Math.min(1, cfg.particulas.densidade * 0.78))
				);
		ambGeo.setDrawRange(0, qtdAmb);
		if (qtdAmb > 0) {
			const posAttr = ambGeo.getAttribute('position') as ThreeNS.BufferAttribute;
			const arr = posAttr.array as Float32Array;
			const dirY = cfg.particulas.estilo === 'neve-cristal' ? -1 : 1;
			for (let i = 0; i < qtdAmb; i++) {
				const idx = i * 3;
				let novoY = arr[idx + 1]! + ambVelY[i]! * dirY * dt * ritmo;
				if (dirY > 0 && novoY > 4.2) novoY = -2.5;
				if (dirY < 0 && novoY < -2.6) novoY = 4.2;
				arr[idx + 1] = novoY;
				arr[idx] = arr[idx]! + Math.sin(tempo * 0.8 + ambFas[i]! * 6.28) * 0.16 * dt;
			}
			posAttr.needsUpdate = true;
			ambMat.uniforms.uTime.value = tempo;
		}

		// Confetes 3D físicos
		let algumConfeteAtivo = false;
		const arrasto = Math.pow(0.985, dt * 60);
		for (let i = 0; i < MAX_CONFETES; i++) {
			const c = confetes[i]!;
			if (!c.ativo) continue;
			c.vida += dt;
			if (c.vida >= c.vidaMax || c.y < -3.4) {
				c.ativo = false;
				dummy.position.set(0, -30, 0);
				dummy.scale.set(0, 0, 0);
				dummy.updateMatrix();
				confeteMesh.setMatrixAt(i, dummy.matrix);
				algumConfeteAtivo = true;
				continue;
			}
			algumConfeteAtivo = true;
			c.vx *= arrasto;
			c.vz *= arrasto;
			c.vy = c.vy * arrasto - 4.4 * dt;
			c.x += (c.vx + Math.sin(c.vida * 5 + i) * 0.45) * dt;
			c.y += c.vy * dt;
			c.z += c.vz * dt;
			c.rx += c.vrx * dt;
			c.ry += c.vry * dt;
			c.rz += c.vrz * dt;

			const fade =
				c.vida > c.vidaMax * 0.72
					? Math.max(0, 1 - (c.vida - c.vidaMax * 0.72) / (c.vidaMax * 0.28))
					: 1;
			dummy.position.set(c.x, c.y, c.z);
			dummy.rotation.set(c.rx, c.ry, c.rz);
			dummy.scale.set(c.escalaX * fade, c.escalaY * fade, 1);
			dummy.updateMatrix();
			confeteMesh.setMatrixAt(i, dummy.matrix);
		}
		if (algumConfeteAtivo) {
			confeteMesh.instanceMatrix.needsUpdate = true;
		}

		renderer.render(cena, camera);
		if (!estado.calmo) {
			raf = requestAnimationFrame(quadro);
		}
	}

	function garantirLoop() {
		if (destruido || document.hidden) return;
		if (estado.calmo) {
			renderer.render(cena, camera);
			return;
		}
		if (!raf) {
			ultimo = 0;
			raf = requestAnimationFrame(quadro);
		}
	}

	const aoVisDoc = () => {
		if (document.hidden) {
			if (raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			}
		} else {
			garantirLoop();
		}
	};
	document.addEventListener('visibilitychange', aoVisDoc);

	sincronizarCoresELuzes();
	garantirLoop();

	return {
		atualizar(novo) {
			if (destruido) return;
			estado = novo;
			sincronizarCoresELuzes();
			if (novo.calmo && raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			}
			garantirLoop();
		},
		dispararExplosao,
		destruir() {
			destruido = true;
			if (raf) cancelAnimationFrame(raf);
			document.removeEventListener('visibilitychange', aoVisDoc);
			fundoGeo.dispose();
			fundoMat.dispose();
			pisoGeo.dispose();
			pisoMat.dispose();
			pocaGeo.dispose();
			pocaMat.dispose();
			emblemaPisoGeo.dispose();
			emblemaPisoMat.dispose();
			texturaResistencia?.dispose();
			anelExt.geometry.dispose();
			anelMed.geometry.dispose();
			anelInt.geometry.dispose();
			holocronGeo.dispose();
			holocronMat.dispose();
			hiperespaco.destruir();
			laminaGeo.dispose();
			sabreMatE.dispose();
			sabreMatD.dispose();
			matOuroPbr.dispose();
			matBrilhoPbr.dispose();
			feixeGeo.dispose();
			feixes.forEach((f) => f.mat.dispose());
			ondaGeo.dispose();
			ondaMat.dispose();
			ambGeo.dispose();
			ambMat.dispose();
			confeteGeo.dispose();
			confeteMat.dispose();
			envTex.dispose();
			renderer.dispose();
		}
	};
}
