/**
 * Infraestrutura compartilhada de WebGL / Three.js + Shaders GLSL do Hall da Fama e
 * da Cerimônia do Eagles Awards.
 *
 * Princípios:
 *  - Importação 100% client-only (lazy `import('three')`) para não impactar SSR/API nem rotas fora do Hall.
 *  - Fallback silencioso sem erros de console caso o dispositivo/navegador não tenha WebGL.
 *  - Ambiente HDRI procedural (PMREM) gerado em memória em <10ms: reflexos metálicos de estúdio 100% offline.
 *  - Watchdog adaptativo de FPS para manter fluidez na maioria dos dispositivos.
 */
import type * as ThreeNS from 'three';
import type { EstiloParticulas } from '$shared/hall/visual';

export type ThreeLib = typeof ThreeNS;

let promessaThree: Promise<ThreeLib> | null = null;
let promessaGltf: Promise<
	typeof import('three/examples/jsm/loaders/GLTFLoader.js').GLTFLoader
> | null = null;
let webglCache: boolean | null = null;

/** Carrega Three.js sob demanda (apenas no navegador). Se falhar, a próxima vez tenta de novo. */
export function carregarThree(): Promise<ThreeLib> {
	promessaThree ??= import('three').catch((erro) => {
		promessaThree = null;
		throw erro;
	});
	return promessaThree;
}

/** Carrega GLTFLoader sob demanda (apenas quando um troféu exclusivo 3D `.glb` é exibido). */
export function carregarGLTFLoader() {
	promessaGltf ??= import('three/examples/jsm/loaders/GLTFLoader.js')
		.then((m) => m.GLTFLoader)
		.catch((erro) => {
			promessaGltf = null;
			throw erro;
		});
	return promessaGltf;
}

/** Verifica se o navegador consegue criar um contexto WebGL funcional, sem lançar erro. */
export function suportaWebGL(): boolean {
	if (typeof window === 'undefined' || typeof document === 'undefined') return false;
	if (webglCache !== null) return webglCache;
	try {
		const c = document.createElement('canvas');
		const gl =
			c.getContext('webgl2', {
				powerPreference: 'high-performance',
				failIfMajorPerformanceCaveat: false
			}) ??
			c.getContext('webgl', {
				powerPreference: 'high-performance',
				failIfMajorPerformanceCaveat: false
			});
		if (!gl) {
			webglCache = false;
			return false;
		}
		// Libera o contexto de detecção imediatamente para não gastar slots de WebGL.
		const ext = gl.getExtension('WEBGL_lose_context');
		ext?.loseContext();
		webglCache = true;
		return true;
	} catch {
		webglCache = false;
		return false;
	}
}

/**
 * Cria um WebGLRenderer seguro com ACES Filmic tone mapping e fallback limpo.
 * Devolve `null` caso o navegador bloqueie WebGL em tempo de execução.
 */
export function criarRendererSeguro(
	THREE: ThreeLib,
	canvas: HTMLCanvasElement,
	opcoes: { antialias: boolean; dprMax: number; alpha?: boolean }
): ThreeNS.WebGLRenderer | null {
	try {
		const renderer = new THREE.WebGLRenderer({
			canvas,
			antialias: opcoes.antialias,
			alpha: opcoes.alpha ?? true,
			powerPreference: 'high-performance',
			stencil: false,
			depth: true
		});
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opcoes.dprMax));
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 1.15;
		return renderer;
	} catch {
		return null;
	}
}

/**
 * Gera um mapa de ambiente HDRI procedural de estúdio via PMREMGenerator.
 * Dá aos troféus e anéis metálicos reflexos reais de softboxes quentes, luz de recorte
 * e rebatedores dourados sem baixar nenhuma textura externa.
 */
export function criarAmbienteEstudio(
	THREE: ThreeLib,
	renderer: ThreeNS.WebGLRenderer,
	corLuz: string,
	corRecorte: string,
	corFundo: string
): ThreeNS.Texture {
	const pmrem = new THREE.PMREMGenerator(renderer);
	pmrem.compileEquirectangularShader();

	const cenaEnv = new THREE.Scene();
	cenaEnv.background = new THREE.Color(corFundo);

	const painelGeo = new THREE.PlaneGeometry(1, 1);

	const adicionarSoftbox = (
		pos: [number, number, number],
		escala: [number, number],
		cor: string,
		intensidade: number
	) => {
		const c = new THREE.Color(cor).multiplyScalar(intensidade);
		const mat = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
		const mesh = new THREE.Mesh(painelGeo, mat);
		mesh.position.set(pos[0], pos[1], pos[2]);
		mesh.scale.set(escala[0], escala[1], 1);
		mesh.lookAt(0, 0, 0);
		cenaEnv.add(mesh);
	};

	// Softbox superior principal (cria o brilho especular no topo do cálice/escudo)
	adicionarSoftbox([0, 7, 2], [9, 6], corLuz, 3.2);
	// Faixas verticais laterais (realçam curvas cilíndricas do metal polido)
	adicionarSoftbox([-7, 2.5, 4], [2.4, 9], '#ffffff', 2.4);
	adicionarSoftbox([7, 3.2, 3.5], [2.6, 8.5], corRecorte, 2.6);
	// Contra-luz quente atrás do objeto (halo de recorte)
	adicionarSoftbox([0, 4, -7], [8, 5], corLuz, 2.2);
	// Rebatedor de piso suave
	adicionarSoftbox([0, -6, 1], [10, 10], corFundo, 0.9);

	const rt = pmrem.fromScene(cenaEnv, 0.045);

	// Limpa geometria/materiais temporários da cena de estúdio.
	cenaEnv.traverse((obj) => {
		if (obj instanceof THREE.Mesh) {
			obj.geometry.dispose();
			if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
			else obj.material.dispose();
		}
	});
	pmrem.dispose();
	return rt.texture;
}

// ---- Shaders GLSL Customizados --------------------------------------------------

export type MaterialFeixe = ThreeNS.ShaderMaterial & {
	uniforms: {
		uColor: { value: ThreeNS.Color };
		uOpacity: { value: number };
		uTime: { value: number };
		uPulse: { value: number };
	};
};

export type MaterialNebulosa = ThreeNS.ShaderMaterial & {
	uniforms: {
		uTime: { value: number };
		uBg1: { value: ThreeNS.Color };
		uBg2: { value: ThreeNS.Color };
		uLight: { value: ThreeNS.Color };
		uAccent: { value: ThreeNS.Color };
		uFog: { value: number };
		uBloom: { value: number };
		uAudio: { value: number };
		uFocus: { value: number };
		uAlpha: { value: number };
	};
};

export type MaterialSabreLuz = ThreeNS.ShaderMaterial & {
	uniforms: {
		uColor: { value: ThreeNS.Color };
		uTime: { value: number };
		uOpacity: { value: number };
		uPulse: { value: number };
	};
};

export type CampoHiperespaco3D = {
	malha: ThreeNS.LineSegments;
	atualizar: (
		dt: number,
		warp: number,
		velocidade: number,
		corA: string,
		corB: string,
		opacidade: number
	) => void;
	destruir: () => void;
};

export type MaterialOndaChoque = ThreeNS.ShaderMaterial & {
	uniforms: {
		uColor: { value: ThreeNS.Color };
		uProgress: { value: number };
		uIntensity: { value: number };
	};
};

export type MaterialParticulasGPU = ThreeNS.ShaderMaterial & {
	uniforms: {
		uTime: { value: number };
		uPixelRatio: { value: number };
		uStyle: { value: number };
		uOpacity: { value: number };
		uColorA: { value: ThreeNS.Color };
		uColorB: { value: ThreeNS.Color };
		uColorC: { value: ThreeNS.Color };
	};
};

/**
 * Shader volumétrico de feixe de holofote (God-Ray cone) com suavização Fresnel
 * nas bordas laterais, atenuação vertical orgânica e micro-turbulência de poeira.
 */
export function criarMaterialFeixeVolumetrico(
	THREE: ThreeLib,
	corHex: string,
	opacidade = 0.28
): MaterialFeixe {
	return new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		side: THREE.DoubleSide,
		uniforms: {
			uColor: { value: new THREE.Color(corHex) },
			uOpacity: { value: opacidade },
			uTime: { value: 0 },
			uPulse: { value: 1.0 }
		},
		vertexShader: /* glsl */ `
			varying vec2 vUv;
			varying vec3 vNormalView;
			varying vec3 vViewPos;

			void main() {
				vUv = uv;
				vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
				vViewPos = -mvPosition.xyz;
				vNormalView = normalize(normalMatrix * normal);
				gl_Position = projectionMatrix * mvPosition;
			}
		`,
		fragmentShader: /* glsl */ `
			uniform vec3 uColor;
			uniform float uOpacity;
			uniform float uTime;
			uniform float uPulse;

			varying vec2 vUv;
			varying vec3 vNormalView;
			varying vec3 vViewPos;

			void main() {
				vec3 viewDir = normalize(vViewPos);
				float fresnel = pow(abs(dot(normalize(vNormalView), viewDir)), 1.65);
				// vUv.y = 1 no topo do cone (fonte), 0 na base
				float vertical = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
				float shimmer = 0.86 + 0.14 * sin(vUv.x * 18.8495 + uTime * 1.15) * sin(vUv.y * 9.0 - uTime * 0.7);
				float alpha = fresnel * vertical * shimmer * uOpacity * uPulse;
				gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.92));
			}
		`
	}) as MaterialFeixe;
}

/**
 * Shader atmosférico de fundo (nebulosa de palco / galeria) com ondas suaves de luz,
 * profundidade radial e suporte a névoa volumétrica customizável.
 */
export function criarMaterialNebulosaFundo(
	THREE: ThreeLib,
	corFundo1: string,
	corFundo2: string,
	corLuz: string,
	corAcento: string
): MaterialNebulosa {
	return new THREE.ShaderMaterial({
		depthWrite: false,
		transparent: true,
		uniforms: {
			uTime: { value: 0 },
			uBg1: { value: new THREE.Color(corFundo1) },
			uBg2: { value: new THREE.Color(corFundo2) },
			uLight: { value: new THREE.Color(corLuz) },
			uAccent: { value: new THREE.Color(corAcento) },
			uFog: { value: 0.55 },
			uBloom: { value: 0.85 },
			uAudio: { value: 0.0 },
			uFocus: { value: 0.5 },
			uAlpha: { value: 1.0 }
		},
		vertexShader: /* glsl */ `
			varying vec2 vUv;
			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			uniform float uTime;
			uniform vec3 uBg1;
			uniform vec3 uBg2;
			uniform vec3 uLight;
			uniform vec3 uAccent;
			uniform float uFog;
			uniform float uBloom;
			uniform float uAudio;
			uniform float uFocus;
			uniform float uAlpha;

			varying vec2 vUv;

			float hash(vec2 p) {
				return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
			}

			float noise(vec2 p) {
				vec2 i = floor(p);
				vec2 f = fract(p);
				f = f * f * (3.0 - 2.0 * f);
				float a = hash(i);
				float b = hash(i + vec2(1.0, 0.0));
				float c = hash(i + vec2(0.0, 1.0));
				float d = hash(i + vec2(1.0, 1.0));
				return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
			}

			float fbm(vec2 p) {
				float v = 0.0;
				float a = 0.5;
				for (int i = 0; i < 3; i++) {
					v += a * noise(p);
					p = p * 2.03 + vec2(1.7, 9.2);
					a *= 0.5;
				}
				return v;
			}

			void main() {
				vec2 uv = vUv;
				vec2 centered = uv - vec2(0.5, 0.44);
				float dist = length(centered * vec2(1.15, 1.45));

				// Base radial elegante do teatro/museu
				float halo = smoothstep(1.05, 0.0, dist);
				vec3 col = mix(uBg1, uBg2, halo * (0.85 + uFocus * 0.25));

				// Névoa atmosférica fluida
				vec2 flowUv = uv * vec2(2.6, 1.8) + vec2(uTime * 0.045, -uTime * 0.03);
				float mist = fbm(flowUv);
				float mist2 = fbm(uv * vec2(4.1, 2.7) - vec2(uTime * 0.03, uTime * 0.02));
				float cloud = smoothstep(0.28, 0.85, mist * 0.65 + mist2 * 0.35);

				// Brilho superior central e acento periférico
				float topGlow = exp(-length((uv - vec2(0.5, 0.82)) * vec2(1.4, 2.1)) * 2.4);
				float centerGlow = exp(-dist * 3.1) * (0.35 + uAudio * 0.55 + uFocus * 0.35);

				col += uLight * (topGlow * 0.28 + centerGlow * 0.22) * uBloom;
				col += mix(uAccent, uLight, mist) * cloud * uFog * 0.22 * (0.65 + uBloom * 0.4);

				// Vinheta sutil nas bordas
				float vignette = smoothstep(1.18, 0.35, dist);
				col *= mix(0.58, 1.0, vignette);

				gl_FragColor = vec4(col, clamp(uAlpha, 0.0, 1.0));
			}
		`
	}) as MaterialNebulosa;
}

/**
 * Shader de onda de choque dourada 3D para revelação de vencedor e reações.
 */
export function criarMaterialOndaChoque(THREE: ThreeLib, corHex: string): MaterialOndaChoque {
	return new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		side: THREE.DoubleSide,
		uniforms: {
			uColor: { value: new THREE.Color(corHex) },
			uProgress: { value: 1.0 },
			uIntensity: { value: 1.0 }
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
			uniform float uProgress;
			uniform float uIntensity;
			varying vec2 vUv;

			void main() {
				vec2 c = vUv - 0.5;
				float r = length(c) * 2.0;
				float radius = mix(0.08, 0.96, uProgress);
				float width = mix(0.14, 0.025, uProgress);
				float ring = smoothstep(width, 0.0, abs(r - radius));
				float innerGlow = smoothstep(radius, radius * 0.45, r) * (1.0 - uProgress) * 0.35;
				float fade = pow(max(0.0, 1.0 - uProgress), 1.35);
				float alpha = (ring + innerGlow) * fade * uIntensity;
				gl_FragColor = vec4(uColor * (1.1 + ring * 0.7), clamp(alpha, 0.0, 1.0));
			}
		`
	}) as MaterialOndaChoque;
}

export function indiceEstiloParticulas(estilo: EstiloParticulas): number {
	switch (estilo) {
		case 'estrelas-ouro':
			return 0;
		case 'brasas':
			return 1;
		case 'aurora-bokeh':
			return 2;
		case 'penas-e-ouro':
			return 3;
		case 'neve-cristal':
			return 4;
		case 'hiperespaco':
			return 5;
		default:
			return 0;
	}
}

/**
 * Shader GPU de partículas 3D com 5 formas procedurais (estrela 4 pontas, brasa, bokeh suave,
 * partícula cintilante e cristal facetado) + cintilação senoidal por fase.
 */
export function criarMaterialParticulasGPU(
	THREE: ThreeLib,
	corPrincipal: string,
	corBrilho: string,
	corAcento: string
): MaterialParticulasGPU {
	return new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		uniforms: {
			uTime: { value: 0 },
			uPixelRatio: { value: 1 },
			uStyle: { value: 0 },
			uOpacity: { value: 0.9 },
			uColorA: { value: new THREE.Color(corPrincipal) },
			uColorB: { value: new THREE.Color(corBrilho) },
			uColorC: { value: new THREE.Color(corAcento) }
		},
		vertexShader: /* glsl */ `
			attribute float aSize;
			attribute float aPhase;
			attribute float aMix;

			uniform float uTime;
			uniform float uPixelRatio;

			varying float vPhase;
			varying float vMix;
			varying float vTwinkle;

			void main() {
				vPhase = aPhase;
				vMix = aMix;
				vTwinkle = 0.55 + 0.45 * sin(uTime * 2.2 + aPhase * 6.2831);
				vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
				float depthScale = 240.0 / max(1.5, -mvPosition.z);
				gl_PointSize = clamp(aSize * depthScale * uPixelRatio, 1.5, 68.0);
				gl_Position = projectionMatrix * mvPosition;
			}
		`,
		fragmentShader: /* glsl */ `
			uniform float uStyle;
			uniform float uOpacity;
			uniform vec3 uColorA;
			uniform vec3 uColorB;
			uniform vec3 uColorC;

			varying float vPhase;
			varying float vMix;
			varying float vTwinkle;

			void main() {
				vec2 p = gl_PointCoord - 0.5;
				float d = length(p);
				if (d > 0.5) discard;

				float shape = 0.0;
				if (uStyle < 0.5) {
					// Estrela de 4 pontas + núcleo suave
					float core = smoothstep(0.28, 0.0, d);
					float crossH = smoothstep(0.06, 0.0, abs(p.y)) * smoothstep(0.48, 0.0, abs(p.x));
					float crossV = smoothstep(0.06, 0.0, abs(p.x)) * smoothstep(0.48, 0.0, abs(p.y));
					shape = max(core, max(crossH, crossV) * 0.92);
				} else if (uStyle < 1.5) {
					// Brasas incandescentes com halo quente
					shape = pow(smoothstep(0.5, 0.0, d), 1.85);
				} else if (uStyle < 2.5) {
					// Bokeh de cinema (disco translúcido com aro luminoso)
					float disc = smoothstep(0.5, 0.36, d) * 0.42;
					float ring = smoothstep(0.09, 0.0, abs(d - 0.38)) * 0.55;
					shape = disc + ring;
				} else if (uStyle < 3.5) {
					// Pluma/brilho alongado dourado
					vec2 ep = vec2(p.x * 1.9, p.y * 0.95);
					shape = pow(smoothstep(0.5, 0.0, length(ep)), 1.6);
				} else if (uStyle < 4.5) {
					// Cristal facetado em losango
					float diamond = abs(p.x) + abs(p.y);
					shape = smoothstep(0.48, 0.08, diamond);
				} else {
					// Hiperespaço galáctico: núcleo estelar intenso + flare anamórfico horizontal
					float starCore = pow(smoothstep(0.32, 0.0, d), 1.9);
					float flareH = smoothstep(0.055, 0.0, abs(p.y)) * smoothstep(0.5, 0.0, abs(p.x));
					float flareV = smoothstep(0.04, 0.0, abs(p.x)) * smoothstep(0.34, 0.0, abs(p.y));
					shape = clamp(starCore * 1.15 + flareH * 0.9 + flareV * 0.5, 0.0, 1.0);
				}

				vec3 baseCol = vMix < 0.55 ? mix(uColorA, uColorB, vMix / 0.55) : mix(uColorB, uColorC, (vMix - 0.55) / 0.45);
				float alpha = shape * vTwinkle * uOpacity;
				gl_FragColor = vec4(baseCol * (1.0 + shape * 0.35), clamp(alpha, 0.0, 1.0));
			}
		`
	}) as MaterialParticulasGPU;
}

/**
 * Shader de lâmina de Sabre de Luz 3D: núcleo branco incandescente + halo de plasma colorido
 * + micro-pulsação elétrica ao longo do feixe.
 */
export function criarMaterialSabreLuz(THREE: ThreeLib, corHex: string): MaterialSabreLuz {
	return new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		side: THREE.DoubleSide,
		uniforms: {
			uColor: { value: new THREE.Color(corHex) },
			uTime: { value: 0 },
			uOpacity: { value: 0.0 },
			uPulse: { value: 1.0 }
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
			uniform float uTime;
			uniform float uOpacity;
			uniform float uPulse;
			varying vec2 vUv;

			void main() {
				float dx = abs(vUv.x - 0.5) * 2.0;
				float tip = smoothstep(1.0, 0.92, vUv.y) * smoothstep(0.0, 0.06, vUv.y);
				float hum = 0.92 + 0.08 * sin(vUv.y * 28.0 - uTime * 22.0) * sin(uTime * 15.0 + vUv.y * 9.0);
				float core = smoothstep(0.24, 0.0, dx) * tip;
				float glow = pow(max(0.0, 1.0 - dx), 2.35) * tip;
				vec3 col = mix(uColor * (1.25 + 0.35 * uPulse), vec3(1.0), core * 0.92);
				float alpha = clamp((glow * 0.85 + core * 0.7) * hum * uOpacity, 0.0, 1.0);
				gl_FragColor = vec4(col, alpha);
			}
		`
	}) as MaterialSabreLuz;
}

/**
 * Campo estelar 3D de salto no Hiperespaço (`LineSegments`): cada estrela viaja no eixo Z
 * rumo à câmera e estica em feixes luminosos proporcionais a `warp` (sem alocações por frame).
 */
export function criarCampoHiperespaco(
	THREE: ThreeLib,
	quantidade: number,
	corA: string,
	corB: string,
	escalaRaio = 7.5
): CampoHiperespaco3D {
	const qtd = Math.max(16, quantidade);
	const pos = new Float32Array(qtd * 2 * 3);
	const cores = new Float32Array(qtd * 2 * 3);
	const baseX = new Float32Array(qtd);
	const baseY = new Float32Array(qtd);
	const posZ = new Float32Array(qtd);
	const vel = new Float32Array(qtd);
	const tom = new Float32Array(qtd);

	for (let i = 0; i < qtd; i++) {
		const ang = (i * 2.3999632) % (Math.PI * 2);
		const rad = 0.85 + (((i * 37) % 100) / 100) * escalaRaio;
		baseX[i] = Math.cos(ang) * rad;
		baseY[i] = Math.sin(ang) * (rad * 0.62);
		posZ[i] = -26 + ((i * 53) % 100) * 0.32;
		vel[i] = 3.2 + (i % 7) * 0.85;
		tom[i] = (i % 10) / 10;
	}

	const geo = new THREE.BufferGeometry();
	const attrPos = new THREE.BufferAttribute(pos, 3);
	const attrCor = new THREE.BufferAttribute(cores, 3);
	geo.setAttribute('position', attrPos);
	geo.setAttribute('color', attrCor);

	const mat = new THREE.LineBasicMaterial({
		vertexColors: true,
		transparent: true,
		opacity: 0,
		depthWrite: false,
		blending: THREE.AdditiveBlending
	});

	const malha = new THREE.LineSegments(geo, mat);
	malha.frustumCulled = false;

	const cA = new THREE.Color(corA);
	const cB = new THREE.Color(corB);
	const cBranco = new THREE.Color('#ffffff');
	const cTmp = new THREE.Color();
	let ultimaCorAss = '';

	function pintarCores(hexA: string, hexB: string) {
		const ass = `${hexA}|${hexB}`;
		if (ass === ultimaCorAss) return;
		ultimaCorAss = ass;
		cA.set(hexA);
		cB.set(hexB);
		for (let i = 0; i < qtd; i++) {
			const t = tom[i]!;
			if (t < 0.55) cTmp.copy(cBranco).lerp(cA, t / 0.55);
			else cTmp.copy(cA).lerp(cB, (t - 0.55) / 0.45);
			const base = i * 6;
			// Cauda levemente mais suave que a cabeça da estrela
			cores[base] = cTmp.r * 0.45;
			cores[base + 1] = cTmp.g * 0.45;
			cores[base + 2] = cTmp.b * 0.45;
			cores[base + 3] = Math.min(1, cTmp.r * 1.15);
			cores[base + 4] = Math.min(1, cTmp.g * 1.15);
			cores[base + 5] = Math.min(1, cTmp.b * 1.15);
		}
		attrCor.needsUpdate = true;
	}

	pintarCores(corA, corB);

	return {
		malha,
		atualizar(dt, warp, velocidade, hexA, hexB, opacidade) {
			mat.opacity = Math.max(0, Math.min(1, opacidade));
			malha.visible = mat.opacity > 0.01;
			if (!malha.visible) return;
			pintarCores(hexA, hexB);
			const multVel = Math.max(0.1, velocidade) * (0.45 + warp * 2.4);
			const comprimento = 0.08 + warp * 2.35;
			for (let i = 0; i < qtd; i++) {
				let z = posZ[i]! + vel[i]! * dt * multVel;
				if (z > 6.5) z = -26 - ((i * 19) % 10) * 0.4;
				posZ[i] = z;
				const x = baseX[i]!;
				const y = baseY[i]!;
				const base = i * 6;
				pos[base] = x;
				pos[base + 1] = y;
				pos[base + 2] = z - comprimento;
				pos[base + 3] = x;
				pos[base + 4] = y;
				pos[base + 5] = z;
			}
			attrPos.needsUpdate = true;
		},
		destruir() {
			geo.dispose();
			mat.dispose();
		}
	};
}

/**
 * Monitor leve de FPS: reduz DPR suavemente se o dispositivo estiver abaixo de ~28 fps
 * por 2 segundos contínuos, garantindo suavidade em celulares e projetores antigos.
 */
export function criarMonitorFps(aoAjustarDpr: (novoFator: number) => void) {
	let quadros = 0;
	let acumulado = 0;
	let fator = 1;

	return {
		registrar(dtSeg: number) {
			quadros++;
			acumulado += dtSeg;
			if (acumulado < 2.0) return;
			const fps = quadros / acumulado;
			quadros = 0;
			acumulado = 0;
			if (fps < 28 && fator > 0.65) {
				fator = Math.max(0.65, Number((fator - 0.15).toFixed(2)));
				aoAjustarDpr(fator);
			}
		},
		resetar() {
			quadros = 0;
			acumulado = 0;
			fator = 1;
		}
	};
}
